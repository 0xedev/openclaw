import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import { URL } from "node:url";
import type { PlatformConfig, PlatformProvider } from "./types.js";
import type { PlatformService } from "./service.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * HTTP server for the managed platform API
 * Provides REST endpoints for OAuth login, instance provisioning, and management
 */

type RouteHandler = (req: IncomingMessage, res: ServerResponse, params: URLSearchParams) => Promise<void>;

export class PlatformServer {
  private routes = new Map<string, Map<string, RouteHandler>>();

  constructor(
    private service: PlatformService,
    private config: PlatformConfig,
  ) {
    this.setupRoutes();
  }

  private setupRoutes() {
    this.addRoute("GET", "/", this.handleLanding.bind(this));
    this.addRoute("GET", "/dashboard", this.handleDashboard.bind(this));
    this.addRoute("GET", "/api/auth/login/:provider", this.handleLoginStart.bind(this));
    this.addRoute("GET", "/api/auth/callback/:provider", this.handleOAuthCallback.bind(this));
    this.addRoute("POST", "/api/instances", this.handleProvisionInstance.bind(this));
    this.addRoute("GET", "/api/instances", this.handleListInstances.bind(this));
    this.addRoute("GET", "/api/instances/:id", this.handleGetInstance.bind(this));
    this.addRoute("POST", "/api/instances/:id/refresh", this.handleRefreshInstance.bind(this));
    this.addRoute("GET", "/api/user", this.handleGetUser.bind(this));
    this.addRoute("GET", "/health", this.handleHealth.bind(this));
  }

  private addRoute(method: string, path: string, handler: RouteHandler) {
    if (!this.routes.has(path)) {
      this.routes.set(path, new Map());
    }
    this.routes.get(path)?.set(method, handler);
  }

  private async handleLanding(req: IncomingMessage, res: ServerResponse) {
    try {
      const html = await readFile(join(__dirname, "landing.html"), "utf-8");
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(html);
    } catch (err) {
      this.sendJson(res, 500, { error: "Failed to load landing page" });
    }
  }

  private async handleDashboard(req: IncomingMessage, res: ServerResponse) {
    try {
      const html = await readFile(join(__dirname, "dashboard.html"), "utf-8");
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(html);
    } catch (err) {
      this.sendJson(res, 500, { error: "Failed to load dashboard" });
    }
  }

  private async handleLoginStart(req: IncomingMessage, res: ServerResponse, params: URLSearchParams) {
    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const provider = url.pathname.split("/").pop() as PlatformProvider;

    try {
      const { authUrl } = await this.service.handleLogin(provider);
      res.writeHead(302, { Location: authUrl });
      res.end();
    } catch (err) {
      this.sendJson(res, 400, { error: err instanceof Error ? err.message : "Login failed" });
    }
  }

  private async handleOAuthCallback(req: IncomingMessage, res: ServerResponse, params: URLSearchParams) {
    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const provider = url.pathname.split("/").pop() as PlatformProvider;
    const code = params.get("code");
    const state = params.get("state");

    if (!code || !state) {
      this.sendJson(res, 400, { error: "Missing code or state" });
      return;
    }

    try {
      const result = await this.service.handleOAuthCallback({ provider, code, state });
      res.writeHead(302, {
        Location: `/dashboard?token=${result.token}`,
      });
      res.end();
    } catch (err) {
      this.sendJson(res, 400, { error: err instanceof Error ? err.message : "OAuth callback failed" });
    }
  }

  private async handleProvisionInstance(req: IncomingMessage, res: ServerResponse) {
    const auth = this.extractAuth(req);
    if (!auth) {
      this.sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    try {
      const body = await this.readBody(req);
      const request = JSON.parse(body);

      const instance = await this.service.provisionInstance({
        userId: auth.userId,
        instanceName: request.name,
        vpsProvider: request.provider || "railway",
        region: request.region,
      });

      this.sendJson(res, 201, instance);
    } catch (err) {
      this.sendJson(res, 400, { error: err instanceof Error ? err.message : "Provisioning failed" });
    }
  }

  private async handleListInstances(req: IncomingMessage, res: ServerResponse) {
    const auth = this.extractAuth(req);
    if (!auth) {
      this.sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    const instances = this.service.getUserInstances(auth.userId);
    this.sendJson(res, 200, { instances });
  }

  private async handleGetInstance(req: IncomingMessage, res: ServerResponse) {
    const auth = this.extractAuth(req);
    if (!auth) {
      this.sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const id = url.pathname.split("/").pop();

    const instance = this.service.getInstance(id || "");
    if (!instance) {
      this.sendJson(res, 404, { error: "Instance not found" });
      return;
    }

    if (instance.userId !== auth.userId) {
      this.sendJson(res, 403, { error: "Forbidden" });
      return;
    }

    this.sendJson(res, 200, instance);
  }

  private async handleRefreshInstance(req: IncomingMessage, res: ServerResponse) {
    const auth = this.extractAuth(req);
    if (!auth) {
      this.sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const pathParts = url.pathname.split("/");
    const id = pathParts[pathParts.length - 2];

    try {
      const instance = await this.service.refreshInstanceStatus(id);
      this.sendJson(res, 200, instance);
    } catch (err) {
      this.sendJson(res, 400, { error: err instanceof Error ? err.message : "Refresh failed" });
    }
  }

  private async handleGetUser(req: IncomingMessage, res: ServerResponse) {
    const auth = this.extractAuth(req);
    if (!auth) {
      this.sendJson(res, 401, { error: "Unauthorized" });
      return;
    }

    this.sendJson(res, 200, { userId: auth.userId });
  }

  private async handleHealth(req: IncomingMessage, res: ServerResponse) {
    this.sendJson(res, 200, { status: "healthy" });
  }

  private extractAuth(req: IncomingMessage): { userId: string } | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }

    const token = authHeader.slice(7);
    return this.service.validateToken(token);
  }

  private async readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk.toString();
      });
      req.on("end", () => resolve(body));
      req.on("error", reject);
    });
  }

  private sendJson(res: ServerResponse, status: number, data: unknown) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  }

  private matchRoute(method: string, path: string): RouteHandler | null {
    for (const [pattern, methods] of this.routes) {
      const regex = new RegExp(`^${pattern.replace(/:[^/]+/g, "([^/]+)")}$`);
      if (regex.test(path)) {
        const handler = methods.get(method);
        if (handler) {
          return handler;
        }
      }
    }
    return null;
  }

  async handleRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const handler = this.matchRoute(req.method || "GET", url.pathname);

    if (!handler) {
      this.sendJson(res, 404, { error: "Not found" });
      return;
    }

    try {
      await handler(req, res, url.searchParams);
    } catch (err) {
      console.error("Request handler error:", err);
      this.sendJson(res, 500, { error: "Internal server error" });
    }
  }

  start(port: number): void {
    const server = createServer((req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

      if (req.method === "OPTIONS") {
        res.writeHead(200);
        res.end();
        return;
      }

      this.handleRequest(req, res);
    });

    server.listen(port, () => {
      console.log(`Platform server listening on port ${port}`);
    });

    this.service.startCleanupTimer();
  }
}

export function createPlatformServer(service: PlatformService, config: PlatformConfig): PlatformServer {
  return new PlatformServer(service, config);
}
