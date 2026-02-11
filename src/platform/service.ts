import type { IncomingMessage, ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import type { PlatformConfig, PlatformProvider, ProvisionRequest } from "./types.js";
import { createOAuthProvider, generateOAuthState } from "./oauth.js";
import { createProvisioner } from "./provisioner.js";
import { type PlatformStore } from "./store.js";

/**
 * Core platform service for managing ClawdBot instances
 */
export class PlatformService {
  constructor(
    private config: PlatformConfig,
    private store: PlatformStore,
  ) {}

  async handleLogin(provider: PlatformProvider): Promise<{ authUrl: string; sessionId: string }> {
    const providerConfig = this.config.oauth[provider];
    if (!providerConfig) {
      throw new Error(`OAuth provider ${provider} not configured`);
    }

    const state = generateOAuthState();
    const sessionId = randomBytes(16).toString("hex");

    const oauthProvider = createOAuthProvider(provider, providerConfig);
    const authUrl = oauthProvider.getAuthorizationUrl(state);

    this.store.createOAuthSession({
      sessionId,
      state,
      provider,
      redirectUri: providerConfig.callbackUrl,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    return { authUrl, sessionId };
  }

  async handleOAuthCallback(params: {
    provider: PlatformProvider;
    code: string;
    state: string;
  }): Promise<{ token: string; user: { id: string; email: string; displayName: string } }> {
    const providerConfig = this.config.oauth[params.provider];
    if (!providerConfig) {
      throw new Error(`OAuth provider ${params.provider} not configured`);
    }

    const sessions = Array.from(this.store["oauthSessions"].values());
    const session = sessions.find(
      (s) => s.state === params.state && s.provider === params.provider,
    );

    if (!session) {
      throw new Error("Invalid OAuth state");
    }

    if (session.expiresAt < new Date()) {
      this.store.deleteOAuthSession(session.sessionId);
      throw new Error("OAuth session expired");
    }

    const oauthProvider = createOAuthProvider(params.provider, providerConfig);
    const tokenResponse = await oauthProvider.exchangeCodeForToken(params.code);
    const userInfo = await oauthProvider.getUserInfo(tokenResponse.accessToken);

    const user = this.store.createUser({
      email: userInfo.email,
      provider: params.provider,
      providerId: userInfo.providerId,
      displayName: userInfo.displayName,
    });

    this.store.deleteOAuthSession(session.sessionId);

    const jwtToken = randomBytes(32).toString("hex");
    const expiresIn = this.config.jwt.expiresIn || "7d";
    const expiresAt = new Date(Date.now() + this.parseExpiresIn(expiresIn));

    this.store.storeJwtToken(jwtToken, user.id, expiresAt);

    return {
      token: jwtToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
    };
  }

  private parseExpiresIn(expiresIn: string): number {
    const match = /^(\d+)([smhd])$/.exec(expiresIn);
    if (!match) {
      return 7 * 24 * 60 * 60 * 1000;
    }
    const [, value, unit] = match;
    const num = Number.parseInt(value);
    switch (unit) {
      case "s":
        return num * 1000;
      case "m":
        return num * 60 * 1000;
      case "h":
        return num * 60 * 60 * 1000;
      case "d":
        return num * 24 * 60 * 60 * 1000;
      default:
        return 7 * 24 * 60 * 60 * 1000;
    }
  }

  validateToken(token: string): { userId: string } | null {
    return this.store.validateJwtToken(token);
  }

  async provisionInstance(request: ProvisionRequest) {
    const vpsConfig = this.config.vps[request.vpsProvider as keyof typeof this.config.vps];
    if (!vpsConfig) {
      throw new Error(`VPS provider ${request.vpsProvider} not configured`);
    }

    const provisioner = createProvisioner(request.vpsProvider, vpsConfig);
    const instance = await provisioner.provisionInstance(request);

    this.store.createInstance(instance);

    setTimeout(async () => {
      try {
        const status = await provisioner.getInstanceStatus(instance.vpsInstanceId);
        this.store.updateInstance(instance.id, {
          status: status.status,
          domain: status.domain,
          lastHealthCheck: new Date(),
        });
      } catch (err) {
        this.store.updateInstance(instance.id, {
          status: "failed",
          lastHealthCheck: new Date(),
        });
      }
    }, 5000);

    return instance;
  }

  getUserInstances(userId: string) {
    return this.store.getUserInstances(userId);
  }

  getInstance(instanceId: string) {
    return this.store.getInstance(instanceId);
  }

  async refreshInstanceStatus(instanceId: string) {
    const instance = this.store.getInstance(instanceId);
    if (!instance) {
      throw new Error("Instance not found");
    }

    const vpsConfig = this.config.vps[instance.vpsProvider as keyof typeof this.config.vps];
    if (!vpsConfig) {
      throw new Error(`VPS provider ${instance.vpsProvider} not configured`);
    }

    const provisioner = createProvisioner(instance.vpsProvider, vpsConfig);
    const status = await provisioner.getInstanceStatus(instance.vpsInstanceId);

    this.store.updateInstance(instanceId, {
      status: status.status,
      domain: status.domain,
      lastHealthCheck: new Date(),
    });

    return this.store.getInstance(instanceId);
  }

  startCleanupTimer() {
    setInterval(
      () => {
        this.store.cleanupExpiredSessions();
      },
      5 * 60 * 1000,
    );
  }
}

export function createPlatformService(
  config: PlatformConfig,
  store: PlatformStore,
): PlatformService {
  return new PlatformService(config, store);
}
