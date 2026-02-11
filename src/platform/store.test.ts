import { describe, it, expect, beforeEach } from "vitest";
import type { PlatformProvider } from "./types.js";
import { createPlatformStore } from "./store.js";

describe("PlatformStore", () => {
  let store: ReturnType<typeof createPlatformStore>;

  beforeEach(() => {
    store = createPlatformStore();
  });

  describe("User Management", () => {
    it("should create a new user", () => {
      const user = store.createUser({
        email: "test@example.com",
        provider: "github",
        providerId: "12345",
        displayName: "Test User",
      });

      expect(user).toBeDefined();
      expect(user.email).toBe("test@example.com");
      expect(user.provider).toBe("github");
      expect(user.providerId).toBe("12345");
      expect(user.displayName).toBe("Test User");
      expect(user.id).toBeTruthy();
    });

    it("should return existing user on duplicate creation", () => {
      const user1 = store.createUser({
        email: "test@example.com",
        provider: "github",
        providerId: "12345",
        displayName: "Test User",
      });

      const user2 = store.createUser({
        email: "test@example.com",
        provider: "github",
        providerId: "12345",
        displayName: "Test User",
      });

      expect(user1.id).toBe(user2.id);
    });

    it("should get user by id", () => {
      const user = store.createUser({
        email: "test@example.com",
        provider: "github",
        providerId: "12345",
        displayName: "Test User",
      });

      const found = store.getUserById(user.id);
      expect(found).toBeDefined();
      expect(found?.email).toBe("test@example.com");
    });

    it("should get user by provider id", () => {
      const user = store.createUser({
        email: "test@example.com",
        provider: "github",
        providerId: "12345",
        displayName: "Test User",
      });

      const found = store.getUserByProviderId("github", "12345");
      expect(found).toBeDefined();
      expect(found?.email).toBe("test@example.com");
    });
  });

  describe("Instance Management", () => {
    it("should create and retrieve an instance", () => {
      const instance = {
        id: "inst-123",
        userId: "user-123",
        name: "my-bot",
        status: "running" as const,
        vpsProvider: "railway" as const,
        vpsInstanceId: "vps-123",
        domain: "https://example.com",
        setupPassword: "pass123",
        gatewayToken: "token123",
        createdAt: new Date(),
        lastHealthCheck: new Date(),
        metadata: {},
      };

      store.createInstance(instance);

      const found = store.getInstance("inst-123");
      expect(found).toBeDefined();
      expect(found?.name).toBe("my-bot");
    });

    it("should list user instances", () => {
      const instance1 = {
        id: "inst-1",
        userId: "user-1",
        name: "bot-1",
        status: "running" as const,
        vpsProvider: "railway" as const,
        vpsInstanceId: "vps-1",
        domain: null,
        setupPassword: "pass1",
        gatewayToken: "token1",
        createdAt: new Date(),
        lastHealthCheck: null,
        metadata: {},
      };

      const instance2 = {
        id: "inst-2",
        userId: "user-1",
        name: "bot-2",
        status: "running" as const,
        vpsProvider: "railway" as const,
        vpsInstanceId: "vps-2",
        domain: null,
        setupPassword: "pass2",
        gatewayToken: "token2",
        createdAt: new Date(),
        lastHealthCheck: null,
        metadata: {},
      };

      store.createInstance(instance1);
      store.createInstance(instance2);

      const instances = store.getUserInstances("user-1");
      expect(instances).toHaveLength(2);
      expect(instances.map((i) => i.name)).toContain("bot-1");
      expect(instances.map((i) => i.name)).toContain("bot-2");
    });

    it("should update instance", () => {
      const instance = {
        id: "inst-123",
        userId: "user-123",
        name: "my-bot",
        status: "provisioning" as const,
        vpsProvider: "railway" as const,
        vpsInstanceId: "vps-123",
        domain: null,
        setupPassword: "pass123",
        gatewayToken: "token123",
        createdAt: new Date(),
        lastHealthCheck: null,
        metadata: {},
      };

      store.createInstance(instance);

      const updated = store.updateInstance("inst-123", {
        status: "running",
        domain: "https://example.com",
      });

      expect(updated).toBe(true);

      const found = store.getInstance("inst-123");
      expect(found?.status).toBe("running");
      expect(found?.domain).toBe("https://example.com");
    });
  });

  describe("OAuth Session Management", () => {
    it("should create and retrieve OAuth session", () => {
      const session = {
        sessionId: "sess-123",
        state: "state-abc",
        provider: "github" as PlatformProvider,
        redirectUri: "http://localhost:3000/callback",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      };

      store.createOAuthSession(session);

      const found = store.getOAuthSession("sess-123");
      expect(found).toBeDefined();
      expect(found?.state).toBe("state-abc");
    });

    it("should delete OAuth session", () => {
      const session = {
        sessionId: "sess-123",
        state: "state-abc",
        provider: "github" as PlatformProvider,
        redirectUri: "http://localhost:3000/callback",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      };

      store.createOAuthSession(session);
      store.deleteOAuthSession("sess-123");

      const found = store.getOAuthSession("sess-123");
      expect(found).toBeUndefined();
    });
  });

  describe("JWT Token Management", () => {
    it("should store and validate JWT token", () => {
      const token = "jwt-token-123";
      const userId = "user-123";
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      store.storeJwtToken(token, userId, expiresAt);

      const result = store.validateJwtToken(token);
      expect(result).toBeDefined();
      expect(result?.userId).toBe(userId);
    });

    it("should reject expired JWT token", () => {
      const token = "jwt-token-123";
      const userId = "user-123";
      const expiresAt = new Date(Date.now() - 1000);

      store.storeJwtToken(token, userId, expiresAt);

      const result = store.validateJwtToken(token);
      expect(result).toBeNull();
    });

    it("should revoke JWT token", () => {
      const token = "jwt-token-123";
      const userId = "user-123";
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      store.storeJwtToken(token, userId, expiresAt);
      store.revokeJwtToken(token);

      const result = store.validateJwtToken(token);
      expect(result).toBeNull();
    });
  });
});
