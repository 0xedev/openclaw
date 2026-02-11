import { randomBytes } from "node:crypto";
import type { ClawdBotInstance, ProvisionRequest, VpsProvider } from "./types.js";

/**
 * Docker-based provisioning for ClawdBot instances
 * Uses Docker Engine API to create isolated containers per user
 * Docs: https://docs.docker.com/engine/api/
 */

type DockerConfig = {
  host: string;
  port?: number;
  tlsCert?: string;
  tlsKey?: string;
  tlsCa?: string;
};

export class DockerProvisioner {
  private config: DockerConfig;
  private baseUrl: string;

  constructor(config: DockerConfig) {
    this.config = config;
    const port = config.port || 2375;
    const protocol = config.tlsCert ? "https" : "http";
    this.baseUrl = `${protocol}://${config.host}:${port}`;
  }

  private async dockerRequest(path: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    };

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Docker API request failed: ${response.statusText} - ${errorText}`);
    }

    const contentType = response.headers.get("content-type");
    if (contentType?.includes("application/json")) {
      return response.json();
    }
    return response.text();
  }

  async provisionInstance(request: ProvisionRequest): Promise<ClawdBotInstance> {
    const setupPassword = randomBytes(16).toString("hex");
    const gatewayToken = randomBytes(32).toString("hex");
    const containerName = `clawdbot-${request.userId.slice(0, 8)}-${randomBytes(4).toString("hex")}`;

    const containerConfig = {
      Image: "ghcr.io/openclaw/openclaw:latest",
      name: containerName,
      Env: [
        `SETUP_PASSWORD=${setupPassword}`,
        `OPENCLAW_GATEWAY_TOKEN=${gatewayToken}`,
        `PORT=8080`,
        `OPENCLAW_STATE_DIR=/data/.openclaw`,
        `OPENCLAW_WORKSPACE_DIR=/data/workspace`,
      ],
      ExposedPorts: {
        "8080/tcp": {},
      },
      HostConfig: {
        RestartPolicy: {
          Name: "unless-stopped",
        },
        Memory: 512 * 1024 * 1024,
        MemorySwap: 1024 * 1024 * 1024,
        CpuShares: 512,
        PublishAllPorts: true,
      },
      Labels: {
        "openclaw.user": request.userId,
        "openclaw.instance": request.instanceName,
        "openclaw.managed": "true",
      },
    };

    const createResponse = await this.dockerRequest("/containers/create", {
      method: "POST",
      body: JSON.stringify(containerConfig),
    });

    const containerId = createResponse.Id;

    await this.dockerRequest(`/containers/${containerId}/start`, {
      method: "POST",
    });

    const instance: ClawdBotInstance = {
      id: randomBytes(16).toString("hex"),
      userId: request.userId,
      name: request.instanceName,
      status: "provisioning",
      vpsProvider: "docker",
      vpsInstanceId: containerId,
      domain: null,
      setupPassword,
      gatewayToken,
      createdAt: new Date(),
      lastHealthCheck: null,
      metadata: {
        containerName,
        region: request.region || "local",
      },
    };

    return instance;
  }

  async getInstanceStatus(vpsInstanceId: string): Promise<{
    status: "running" | "stopped" | "failed";
    domain: string | null;
  }> {
    try {
      const containerInfo = await this.dockerRequest(`/containers/${vpsInstanceId}/json`);

      const isRunning = containerInfo.State?.Running === true;
      const status = isRunning ? "running" : "stopped";

      const ports = containerInfo.NetworkSettings?.Ports?.["8080/tcp"];
      let domain = null;

      if (ports && ports.length > 0) {
        const hostPort = ports[0].HostPort;
        const hostIp = ports[0].HostIp || this.config.host;
        domain = `http://${hostIp}:${hostPort}`;
      }

      return { status, domain };
    } catch (err) {
      return { status: "failed", domain: null };
    }
  }

  async deleteInstance(vpsInstanceId: string): Promise<void> {
    await this.dockerRequest(`/containers/${vpsInstanceId}/stop`, {
      method: "POST",
    });

    await this.dockerRequest(`/containers/${vpsInstanceId}?force=true`, {
      method: "DELETE",
    });
  }
}

/**
 * Hetzner Cloud API integration for VPS provisioning
 * Creates a dedicated VPS with Docker pre-installed
 * Docs: https://docs.hetzner.cloud/
 */

type HetznerConfig = {
  apiToken: string;
  sshKeyId?: string;
};

export class HetznerProvisioner {
  private config: HetznerConfig;
  private baseUrl = "https://api.hetzner.cloud/v1";

  constructor(config: HetznerConfig) {
    this.config = config;
  }

  private async hetznerRequest(path: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.config.apiToken}`,
      ...((options.headers as Record<string, string>) || {}),
    };

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Hetzner API request failed: ${response.statusText} - ${errorText}`);
    }

    return response.json();
  }

  async provisionInstance(request: ProvisionRequest): Promise<ClawdBotInstance> {
    const setupPassword = randomBytes(16).toString("hex");
    const gatewayToken = randomBytes(32).toString("hex");

    const cloudInitScript = `#cloud-config
runcmd:
  - apt-get update
  - apt-get install -y docker.io docker-compose
  - systemctl enable docker
  - systemctl start docker
  - docker run -d \\
      --name clawdbot-${request.instanceName} \\
      --restart unless-stopped \\
      -p 8080:8080 \\
      -e SETUP_PASSWORD=${setupPassword} \\
      -e OPENCLAW_GATEWAY_TOKEN=${gatewayToken} \\
      -e PORT=8080 \\
      -e OPENCLAW_STATE_DIR=/data/.openclaw \\
      -e OPENCLAW_WORKSPACE_DIR=/data/workspace \\
      ghcr.io/openclaw/openclaw:latest
`;

    const serverConfig = {
      name: `clawdbot-${request.userId.slice(0, 8)}-${request.instanceName}`,
      server_type: "cx11",
      image: "ubuntu-22.04",
      location: request.region || "nbg1",
      user_data: cloudInitScript,
      ssh_keys: this.config.sshKeyId ? [this.config.sshKeyId] : [],
      labels: {
        "openclaw.user": request.userId,
        "openclaw.instance": request.instanceName,
        "openclaw.managed": "true",
      },
    };

    const createResponse = await this.hetznerRequest("/servers", {
      method: "POST",
      body: JSON.stringify(serverConfig),
    });

    const serverId = createResponse.server.id;
    const serverIp = createResponse.server.public_net.ipv4.ip;

    const instance: ClawdBotInstance = {
      id: randomBytes(16).toString("hex"),
      userId: request.userId,
      name: request.instanceName,
      status: "provisioning",
      vpsProvider: "hetzner",
      vpsInstanceId: String(serverId),
      domain: null,
      setupPassword,
      gatewayToken,
      createdAt: new Date(),
      lastHealthCheck: null,
      metadata: {
        serverIp,
        region: request.region || "nbg1",
      },
    };

    return instance;
  }

  async getInstanceStatus(vpsInstanceId: string): Promise<{
    status: "running" | "stopped" | "failed";
    domain: string | null;
  }> {
    try {
      const response = await this.hetznerRequest(`/servers/${vpsInstanceId}`);
      const server = response.server;

      const isRunning = server.status === "running";
      const status = isRunning ? "running" : "stopped";

      const serverIp = server.public_net.ipv4.ip;
      const domain = serverIp ? `http://${serverIp}:8080` : null;

      return { status, domain };
    } catch (err) {
      return { status: "failed", domain: null };
    }
  }

  async deleteInstance(vpsInstanceId: string): Promise<void> {
    await this.hetznerRequest(`/servers/${vpsInstanceId}`, {
      method: "DELETE",
    });
  }
}

/**
 * Generic provisioner factory
 */
export function createProvisioner(provider: VpsProvider, config: unknown) {
  switch (provider) {
    case "docker":
      return new DockerProvisioner(config as DockerConfig);
    case "hetzner":
      return new HetznerProvisioner(config as HetznerConfig);
    default:
      throw new Error(`Unsupported VPS provider: ${provider}`);
  }
}
