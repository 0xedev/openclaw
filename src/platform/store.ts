import { randomBytes } from "node:crypto";
import type {
  ClawdBotInstance,
  OAuthSession,
  PlatformConfig,
  PlatformProvider,
  UserAccount,
} from "./types.js";

/**
 * In-memory storage for platform data
 * In production, replace with persistent database (PostgreSQL, MongoDB, etc.)
 */
export class PlatformStore {
  private users = new Map<string, UserAccount>();
  private usersByProviderIdMap = new Map<string, string>();
  private instances = new Map<string, ClawdBotInstance>();
  private oauthSessions = new Map<string, OAuthSession>();
  private jwtTokens = new Map<string, { userId: string; expiresAt: Date }>();

  createUser(params: {
    email: string;
    provider: PlatformProvider;
    providerId: string;
    displayName: string;
  }): UserAccount {
    const existingUserId = this.usersByProviderIdMap.get(`${params.provider}:${params.providerId}`);
    if (existingUserId) {
      const user = this.users.get(existingUserId);
      if (user) {
        user.lastLogin = new Date();
        return user;
      }
    }

    const user: UserAccount = {
      id: randomBytes(16).toString("hex"),
      email: params.email,
      provider: params.provider,
      providerId: params.providerId,
      displayName: params.displayName,
      createdAt: new Date(),
      lastLogin: new Date(),
    };

    this.users.set(user.id, user);
    this.usersByProviderIdMap.set(`${params.provider}:${params.providerId}`, user.id);
    return user;
  }

  getUserById(userId: string): UserAccount | undefined {
    return this.users.get(userId);
  }

  getUserByProviderId(provider: PlatformProvider, providerId: string): UserAccount | undefined {
    const userId = this.usersByProviderIdMap.get(`${provider}:${providerId}`);
    return userId ? this.users.get(userId) : undefined;
  }

  createInstance(instance: ClawdBotInstance): void {
    this.instances.set(instance.id, instance);
  }

  getInstance(instanceId: string): ClawdBotInstance | undefined {
    return this.instances.get(instanceId);
  }

  getUserInstances(userId: string): ClawdBotInstance[] {
    return Array.from(this.instances.values()).filter((inst) => inst.userId === userId);
  }

  updateInstance(instanceId: string, updates: Partial<ClawdBotInstance>): boolean {
    const instance = this.instances.get(instanceId);
    if (!instance) {
      return false;
    }
    Object.assign(instance, updates);
    return true;
  }

  createOAuthSession(session: OAuthSession): void {
    this.oauthSessions.set(session.sessionId, session);
  }

  getOAuthSession(sessionId: string): OAuthSession | undefined {
    return this.oauthSessions.get(sessionId);
  }

  deleteOAuthSession(sessionId: string): void {
    this.oauthSessions.delete(sessionId);
  }

  storeJwtToken(token: string, userId: string, expiresAt: Date): void {
    this.jwtTokens.set(token, { userId, expiresAt });
  }

  validateJwtToken(token: string): { userId: string } | null {
    const data = this.jwtTokens.get(token);
    if (!data) {
      return null;
    }
    if (data.expiresAt < new Date()) {
      this.jwtTokens.delete(token);
      return null;
    }
    return { userId: data.userId };
  }

  revokeJwtToken(token: string): void {
    this.jwtTokens.delete(token);
  }

  cleanupExpiredSessions(): void {
    const now = new Date();
    for (const [sessionId, session] of this.oauthSessions) {
      if (session.expiresAt < now) {
        this.oauthSessions.delete(sessionId);
      }
    }
    for (const [token, data] of this.jwtTokens) {
      if (data.expiresAt < now) {
        this.jwtTokens.delete(token);
      }
    }
  }
}

export function createPlatformStore(): PlatformStore {
  return new PlatformStore();
}
