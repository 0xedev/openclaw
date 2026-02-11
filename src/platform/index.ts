/**
 * Managed platform module for ClawdBot
 * Enables non-technical users to deploy instances via social login
 */

export { createPlatformStore, type PlatformStore } from "./store.js";
export { createPlatformService, PlatformService } from "./service.js";
export { createPlatformServer, PlatformServer } from "./server.js";
export { createProvisioner } from "./provisioner.js";
export { createOAuthProvider } from "./oauth.js";
export type {
  PlatformProvider,
  UserAccount,
  ClawdBotInstance,
  InstanceStatus,
  VpsProvider,
  ProvisionRequest,
  OAuthSession,
  PlatformConfig,
} from "./types.js";
