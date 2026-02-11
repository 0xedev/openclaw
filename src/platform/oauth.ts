import { randomBytes } from "node:crypto";
import type { PlatformConfig, PlatformProvider } from "./types.js";

/**
 * OAuth provider implementations for GitHub, Discord, and Google
 */

type OAuthProviderConfig = {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
};

type OAuthTokenResponse = {
  accessToken: string;
  tokenType: string;
  scope?: string;
  expiresIn?: number;
};

type UserInfo = {
  providerId: string;
  email: string;
  displayName: string;
};

export class GitHubOAuthProvider {
  private config: OAuthProviderConfig;

  constructor(config: OAuthProviderConfig) {
    this.config = config;
  }

  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.callbackUrl,
      scope: "user:email read:user",
      state,
    });
    return `https://github.com/login/oauth/authorize?${params}`;
  }

  async exchangeCodeForToken(code: string): Promise<OAuthTokenResponse> {
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code,
        redirect_uri: this.config.callbackUrl,
      }),
    });

    if (!response.ok) {
      throw new Error(`GitHub OAuth token exchange failed: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      accessToken: data.access_token,
      tokenType: data.token_type,
      scope: data.scope,
    };
  }

  async getUserInfo(accessToken: string): Promise<UserInfo> {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github.v3+json",
      },
    });

    if (!response.ok) {
      throw new Error(`GitHub user info fetch failed: ${response.statusText}`);
    }

    const user = await response.json();

    let email = user.email;
    if (!email) {
      const emailsResponse = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github.v3+json",
        },
      });
      if (emailsResponse.ok) {
        const emails = await emailsResponse.json();
        const primaryEmail = emails.find((e: { primary: boolean }) => e.primary);
        email = primaryEmail?.email || emails[0]?.email;
      }
    }

    return {
      providerId: String(user.id),
      email: email || `${user.login}@github.users.noreply.github.com`,
      displayName: user.name || user.login,
    };
  }
}

export class DiscordOAuthProvider {
  private config: OAuthProviderConfig;

  constructor(config: OAuthProviderConfig) {
    this.config = config;
  }

  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.callbackUrl,
      response_type: "code",
      scope: "identify email",
      state,
    });
    return `https://discord.com/api/oauth2/authorize?${params}`;
  }

  async exchangeCodeForToken(code: string): Promise<OAuthTokenResponse> {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: this.config.callbackUrl,
    });

    const response = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });

    if (!response.ok) {
      throw new Error(`Discord OAuth token exchange failed: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      accessToken: data.access_token,
      tokenType: data.token_type,
      expiresIn: data.expires_in,
      scope: data.scope,
    };
  }

  async getUserInfo(accessToken: string): Promise<UserInfo> {
    const response = await fetch("https://discord.com/api/users/@me", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Discord user info fetch failed: ${response.statusText}`);
    }

    const user = await response.json();
    return {
      providerId: user.id,
      email: user.email || `${user.username}@discord.users.noreply.com`,
      displayName: user.global_name || user.username,
    };
  }
}

export class GoogleOAuthProvider {
  private config: OAuthProviderConfig;

  constructor(config: OAuthProviderConfig) {
    this.config = config;
  }

  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.callbackUrl,
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "offline",
      prompt: "consent",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  async exchangeCodeForToken(code: string): Promise<OAuthTokenResponse> {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: this.config.callbackUrl,
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });

    if (!response.ok) {
      throw new Error(`Google OAuth token exchange failed: ${response.statusText}`);
    }

    const data = await response.json();
    return {
      accessToken: data.access_token,
      tokenType: data.token_type,
      expiresIn: data.expires_in,
      scope: data.scope,
    };
  }

  async getUserInfo(accessToken: string): Promise<UserInfo> {
    const response = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Google user info fetch failed: ${response.statusText}`);
    }

    const user = await response.json();
    return {
      providerId: user.id,
      email: user.email,
      displayName: user.name || user.email,
    };
  }
}

export function createOAuthProvider(provider: PlatformProvider, config: OAuthProviderConfig) {
  switch (provider) {
    case "github":
      return new GitHubOAuthProvider(config);
    case "discord":
      return new DiscordOAuthProvider(config);
    case "google":
      return new GoogleOAuthProvider(config);
    default:
      throw new Error(`Unsupported OAuth provider: ${provider}`);
  }
}

export function generateOAuthState(): string {
  return randomBytes(32).toString("hex");
}
