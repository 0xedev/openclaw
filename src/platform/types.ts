/**
 * Type definitions for the managed platform service
 * Enables non-technical users to deploy ClawdBot instances via social login
 */

export type PlatformProvider = "github" | "discord" | "google";

export type UserAccount = {
  id: string;
  email: string;
  provider: PlatformProvider;
  providerId: string;
  displayName: string;
  createdAt: Date;
  lastLogin: Date;
};

export type InstanceStatus = "provisioning" | "running" | "stopped" | "failed" | "deleted";

export type VpsProvider = "docker" | "hetzner" | "digitalocean" | "vultr";

export type ClawdBotInstance = {
  id: string;
  userId: string;
  name: string;
  status: InstanceStatus;
  vpsProvider: VpsProvider;
  vpsInstanceId: string;
  domain: string | null;
  setupPassword: string;
  gatewayToken: string;
  createdAt: Date;
  lastHealthCheck: Date | null;
  metadata: {
    region?: string;
    plan?: string;
    [key: string]: unknown;
  };
};

export type ProvisionRequest = {
  userId: string;
  instanceName: string;
  vpsProvider: VpsProvider;
  region?: string;
};

export type OAuthSession = {
  sessionId: string;
  state: string;
  provider: PlatformProvider;
  redirectUri: string;
  createdAt: Date;
  expiresAt: Date;
};

export type PlatformConfig = {
  oauth: {
    github?: {
      clientId: string;
      clientSecret: string;
      callbackUrl: string;
    };
    discord?: {
      clientId: string;
      clientSecret: string;
      callbackUrl: string;
    };
    google?: {
      clientId: string;
      clientSecret: string;
      callbackUrl: string;
    };
  };
  vps: {
    docker?: {
      host: string;
      port?: number;
      tlsCert?: string;
      tlsKey?: string;
      tlsCa?: string;
    };
    hetzner?: {
      apiToken: string;
      sshKeyId?: string;
    };
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  database: {
    url: string;
  };
};
