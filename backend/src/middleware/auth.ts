/**
 * Authentication Middleware
 * Validates JWT tokens from Azure AD
 */

import { ConfidentialClientApplication } from "@azure/msal-node";
import { getConfig } from "../config";
import { logger } from "../utils/logger";
import * as jwt from "jsonwebtoken";

interface UserContext {
  userId: string;
  email: string;
  name: string;
  roles?: string[];
}

/**
 * Validate JWT token
 */
export async function validateJWT(token: string): Promise<UserContext | null> {
  try {
    const config = await getConfig();

    // Decode token without verification first to get claims
    const decoded = jwt.decode(token) as any;

    if (!decoded) {
      logger.warn("Invalid token format");
      return null;
    }

    // In a production environment, you would verify the token signature
    // using Azure AD public keys (JWKS endpoint)
    // For this demo, we'll do basic validation

    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp < now) {
      logger.warn("Token expired");
      return null;
    }

    // Extract user information
    const userContext: UserContext = {
      userId: decoded.oid || decoded.sub,
      email: decoded.email || decoded.preferred_username,
      name: decoded.name || "Unknown User",
      roles: decoded.roles || [],
    };

    logger.info("Token validated", {
      userId: userContext.userId,
      email: userContext.email,
    });

    return userContext;
  } catch (error) {
    logger.error("Token validation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Get access token for service-to-service calls
 */
export async function getServiceAccessToken(
  scopes: string[]
): Promise<string | null> {
  try {
    const config = await getConfig();

    const msalConfig = {
      auth: {
        clientId: config.azure.clientId,
        authority: `https://login.microsoftonline.com/${config.azure.tenantId}`,
        clientSecret: config.azure.clientSecret,
      },
    };

    const cca = new ConfidentialClientApplication(msalConfig);

    const result = await cca.acquireTokenByClientCredential({
      scopes,
    });

    return result?.accessToken || null;
  } catch (error) {
    logger.error("Failed to acquire service token", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
