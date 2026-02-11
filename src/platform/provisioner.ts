import { randomBytes } from "node:crypto";
import type { ClawdBotInstance, ProvisionRequest, VpsProvider } from "./types.js";

/**
 * Railway API integration for provisioning ClawdBot instances
 * Docs: https://docs.railway.app/reference/public-api
 */

type RailwayConfig = {
  apiToken: string;
  templateId?: string;
};

export class RailwayProvisioner {
  private config: RailwayConfig;

  constructor(config: RailwayConfig) {
    this.config = config;
  }

  private async graphqlRequest(query: string, variables: Record<string, unknown> = {}) {
    const response = await fetch("https://backboard.railway.app/graphql/v2", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiToken}`,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new Error(`Railway API request failed: ${response.statusText}`);
    }

    const result = await response.json();
    if (result.errors) {
      throw new Error(`Railway GraphQL errors: ${JSON.stringify(result.errors)}`);
    }

    return result.data;
  }

  async provisionInstance(request: ProvisionRequest): Promise<ClawdBotInstance> {
    const setupPassword = randomBytes(16).toString("hex");
    const gatewayToken = randomBytes(32).toString("hex");

    const createProjectMutation = `
      mutation CreateProject($name: String!) {
        projectCreate(input: { name: $name }) {
          id
          name
        }
      }
    `;

    const projectData = await this.graphqlRequest(createProjectMutation, {
      name: request.instanceName,
    });

    const projectId = projectData.projectCreate.id;

    const createServiceMutation = `
      mutation CreateService($projectId: String!, $source: ServiceSourceInput!) {
        serviceCreate(input: { projectId: $projectId, source: $source }) {
          id
          name
        }
      }
    `;

    const serviceData = await this.graphqlRequest(createServiceMutation, {
      projectId,
      source: {
        image: "ghcr.io/openclaw/openclaw:latest",
      },
    });

    const serviceId = serviceData.serviceCreate.id;

    const setVariablesMutation = `
      mutation SetVariables($serviceId: String!, $variables: String!) {
        variableCollectionUpsert(input: {
          projectId: $projectId,
          serviceId: $serviceId,
          environmentId: $environmentId,
          variables: $variables
        })
      }
    `;

    const variables = {
      SETUP_PASSWORD: setupPassword,
      OPENCLAW_GATEWAY_TOKEN: gatewayToken,
      PORT: "8080",
      OPENCLAW_STATE_DIR: "/data/.openclaw",
      OPENCLAW_WORKSPACE_DIR: "/data/workspace",
    };

    await this.graphqlRequest(setVariablesMutation, {
      serviceId,
      variables: JSON.stringify(variables),
    });

    const instance: ClawdBotInstance = {
      id: randomBytes(16).toString("hex"),
      userId: request.userId,
      name: request.instanceName,
      status: "provisioning",
      vpsProvider: "railway",
      vpsInstanceId: serviceId,
      domain: null,
      setupPassword,
      gatewayToken,
      createdAt: new Date(),
      lastHealthCheck: null,
      metadata: {
        projectId,
        region: request.region || "us-west1",
      },
    };

    return instance;
  }

  async getInstanceStatus(vpsInstanceId: string): Promise<{
    status: "running" | "stopped" | "failed";
    domain: string | null;
  }> {
    const query = `
      query GetService($serviceId: String!) {
        service(id: $serviceId) {
          id
          name
          domains {
            serviceDomains {
              domain
            }
          }
        }
      }
    `;

    const data = await this.graphqlRequest(query, { serviceId: vpsInstanceId });
    const service = data.service;

    const domain =
      service.domains?.serviceDomains?.[0]?.domain ||
      service.domains?.customDomains?.[0]?.domain ||
      null;

    return {
      status: "running",
      domain: domain ? `https://${domain}` : null,
    };
  }

  async deleteInstance(vpsInstanceId: string): Promise<void> {
    const mutation = `
      mutation DeleteService($serviceId: String!) {
        serviceDelete(id: $serviceId)
      }
    `;

    await this.graphqlRequest(mutation, { serviceId: vpsInstanceId });
  }
}

/**
 * Generic provisioner factory
 */
export function createProvisioner(provider: VpsProvider, config: unknown) {
  switch (provider) {
    case "railway":
      return new RailwayProvisioner(config as RailwayConfig);
    default:
      throw new Error(`Unsupported VPS provider: ${provider}`);
  }
}
