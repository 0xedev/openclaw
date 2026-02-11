import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { PlatformConfig } from "../platform/types.js";
import { createPlatformServer } from "../platform/server.js";
import { createPlatformService } from "../platform/service.js";
import { createPlatformStore } from "../platform/store.js";
import { defaultRuntime } from "../runtime.js";

/**
 * Start the managed platform server
 */

export async function startPlatformServer(options: { port?: number; configPath?: string }) {
  const port = options.port || Number.parseInt(process.env.PLATFORM_PORT || "3000");

  const config: PlatformConfig = {
    oauth: {
      github: process.env.GITHUB_CLIENT_ID
        ? {
            clientId: process.env.GITHUB_CLIENT_ID,
            clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
            callbackUrl:
              process.env.GITHUB_CALLBACK_URL ||
              `http://localhost:${port}/api/auth/callback/github`,
          }
        : undefined,
      discord: process.env.DISCORD_CLIENT_ID
        ? {
            clientId: process.env.DISCORD_CLIENT_ID,
            clientSecret: process.env.DISCORD_CLIENT_SECRET || "",
            callbackUrl:
              process.env.DISCORD_CALLBACK_URL ||
              `http://localhost:${port}/api/auth/callback/discord`,
          }
        : undefined,
      google: process.env.GOOGLE_CLIENT_ID
        ? {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
            callbackUrl:
              process.env.GOOGLE_CALLBACK_URL ||
              `http://localhost:${port}/api/auth/callback/google`,
          }
        : undefined,
    },
    vps: {
      docker: process.env.DOCKER_HOST
        ? {
            host: process.env.DOCKER_HOST,
            port: process.env.DOCKER_PORT ? Number.parseInt(process.env.DOCKER_PORT) : undefined,
            tlsCert: process.env.DOCKER_TLS_CERT,
            tlsKey: process.env.DOCKER_TLS_KEY,
            tlsCa: process.env.DOCKER_TLS_CA,
          }
        : undefined,
      hetzner: process.env.HETZNER_API_TOKEN
        ? {
            apiToken: process.env.HETZNER_API_TOKEN,
            sshKeyId: process.env.HETZNER_SSH_KEY_ID,
          }
        : undefined,
    },
    jwt: {
      secret: process.env.JWT_SECRET || randomBytes(32).toString("hex"),
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    },
    database: {
      url: process.env.DATABASE_URL || "",
    },
  };

  if (!config.oauth.github && !config.oauth.discord && !config.oauth.google) {
    defaultRuntime.log("Error: No OAuth providers configured");
    defaultRuntime.log(
      "Set at least one of: GITHUB_CLIENT_ID, DISCORD_CLIENT_ID, or GOOGLE_CLIENT_ID",
    );
    process.exit(1);
  }

  if (!config.vps.docker && !config.vps.hetzner) {
    defaultRuntime.log("Warning: No VPS providers configured");
    defaultRuntime.log("Set DOCKER_HOST or HETZNER_API_TOKEN to enable instance provisioning");
  }

  const store = createPlatformStore();
  const service = createPlatformService(config, store);
  const server = createPlatformServer(service, config);

  server.start(port);

  defaultRuntime.log(`Platform server started on port ${port}`);
  defaultRuntime.log(`Landing page: http://localhost:${port}/`);
  defaultRuntime.log(`Dashboard: http://localhost:${port}/dashboard`);
}

function randomBytes(size: number): Buffer {
  return Buffer.from(Array.from({ length: size }, () => Math.floor(Math.random() * 256)));
}
