/**
 * Configuration management for Azure Functions
 * Uses Azure Key Vault for secrets in production and environment variables for local development
 */

import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

interface AppConfiguration {
  azure: {
    tenantId: string;
    clientId: string;
    clientSecret?: string;
  };
  openai: {
    endpoint: string;
    apiKey: string;
    deploymentName: string;
    embeddingDeploymentName: string;
    maxTokens: number;
    temperature: number;
  };
  cosmosDb: {
    endpoint: string;
    key: string;
    databaseName: string;
    containers: {
      conversations: string;
      analytics: string;
    };
  };
  sql: {
    connectionString: string;
  };
  storage: {
    connectionString: string;
    containerName: string;
  };
  keyVault: {
    url: string;
  };
  appInsights: {
    connectionString: string;
  };
  security: {
    allowedOrigins: string[];
    jwtIssuer: string;
    jwtAudience: string;
  };
}

let configCache: AppConfiguration | null = null;

/**
 * Get configuration from environment variables or Key Vault
 */
export async function getConfig(useCache = true): Promise<AppConfiguration> {
  if (useCache && configCache) {
    return configCache;
  }

  const isProduction = process.env.AZURE_FUNCTIONS_ENVIRONMENT === "Production";
  let secretClient: SecretClient | null = null;

  if (isProduction && process.env.KEY_VAULT_URL) {
    const credential = new DefaultAzureCredential();
    secretClient = new SecretClient(process.env.KEY_VAULT_URL, credential);
  }

  const getSecret = async (key: string, defaultValue?: string): Promise<string> => {
    if (secretClient) {
      try {
        const secret = await secretClient.getSecret(key);
        return secret.value || defaultValue || "";
      } catch (error) {
        console.warn(`Failed to retrieve secret ${key} from Key Vault, using environment variable`);
      }
    }
    return process.env[key] || defaultValue || "";
  };

  configCache = {
    azure: {
      tenantId: await getSecret("AZURE_TENANT_ID", ""),
      clientId: await getSecret("AZURE_CLIENT_ID", ""),
      clientSecret: await getSecret("AZURE_CLIENT_SECRET"),
    },
    openai: {
      endpoint: await getSecret("AZURE_OPENAI_ENDPOINT", ""),
      apiKey: await getSecret("AZURE_OPENAI_API_KEY", ""),
      deploymentName: await getSecret("AZURE_OPENAI_DEPLOYMENT_NAME", "gpt-4"),
      embeddingDeploymentName: await getSecret("AZURE_OPENAI_EMBEDDING_DEPLOYMENT", "text-embedding-ada-002"),
      maxTokens: parseInt(await getSecret("OPENAI_MAX_TOKENS", "2000"), 10),
      temperature: parseFloat(await getSecret("OPENAI_TEMPERATURE", "0.7")),
    },
    cosmosDb: {
      endpoint: await getSecret("COSMOS_DB_ENDPOINT", ""),
      key: await getSecret("COSMOS_DB_KEY", ""),
      databaseName: await getSecret("COSMOS_DB_DATABASE_NAME", "EnterpriseAI"),
      containers: {
        conversations: "Conversations",
        analytics: "Analytics",
      },
    },
    sql: {
      connectionString: await getSecret("SQL_CONNECTION_STRING", ""),
    },
    storage: {
      connectionString: await getSecret("AZURE_STORAGE_CONNECTION_STRING", ""),
      containerName: "documents",
    },
    keyVault: {
      url: process.env.KEY_VAULT_URL || "",
    },
    appInsights: {
      connectionString: await getSecret("APPLICATIONINSIGHTS_CONNECTION_STRING", ""),
    },
    security: {
      allowedOrigins: (await getSecret("ALLOWED_ORIGINS", "")).split(","),
      jwtIssuer: `https://login.microsoftonline.com/${await getSecret("AZURE_TENANT_ID", "")}/v2.0`,
      jwtAudience: await getSecret("AZURE_CLIENT_ID", ""),
    },
  };

  return configCache;
}

/**
 * Validate required configuration values
 */
export function validateConfig(config: AppConfiguration): void {
  const required = [
    config.azure.tenantId,
    config.azure.clientId,
    config.openai.endpoint,
    config.openai.apiKey,
    config.cosmosDb.endpoint,
  ];

  if (required.some((value) => !value)) {
    throw new Error("Missing required configuration values. Check environment variables or Key Vault.");
  }
}

export default getConfig;
