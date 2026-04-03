import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { validateJWT } from "../middleware/auth";
import { getAnalytics, logUsage } from "../services/analyticsService";
import { logger } from "../utils/logger";

/**
 * Analytics API Endpoint
 * Retrieves usage analytics and logs usage events
 */

/**
 * GET /api/analytics
 * Get analytics data for the current user or organization
 */
export async function analyticsGetFunction(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  try {
    const authHeader = request.headers.get("authorization");
    if (!authHeader) {
      return {
        status: 401,
        jsonBody: { error: "Missing authorization header" },
      };
    }

    const token = authHeader.replace("Bearer ", "");
    const user = await validateJWT(token);

    if (!user) {
      return {
        status: 401,
        jsonBody: { error: "Invalid or expired token" },
      };
    }

    const timeRange = request.query.get("timeRange") || "7d";
    const scope = request.query.get("scope") || "user";

    // Only admins can view organization-wide analytics
    if (scope === "organization" && !user.roles?.includes("admin")) {
      return {
        status: 403,
        jsonBody: { error: "Insufficient permissions" },
      };
    }

    const analytics = await getAnalytics({
      userId: scope === "user" ? user.userId : undefined,
      timeRange,
    });

    return {
      status: 200,
      jsonBody: analytics,
    };
  } catch (error) {
    logger.error("Get analytics failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      status: 500,
      jsonBody: { error: "Failed to retrieve analytics" },
    };
  }
}

/**
 * POST /api/analytics/log
 * Log a usage event
 */
export async function analyticsLogFunction(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  try {
    const authHeader = request.headers.get("authorization");
    if (!authHeader) {
      return {
        status: 401,
        jsonBody: { error: "Missing authorization header" },
      };
    }

    const token = authHeader.replace("Bearer ", "");
    const user = await validateJWT(token);

    if (!user) {
      return {
        status: 401,
        jsonBody: { error: "Invalid or expired token" },
      };
    }

    const body = await request.json() as any;
    const { eventType, eventData } = body;

    if (!eventType) {
      return {
        status: 400,
        jsonBody: { error: "eventType is required" },
      };
    }

    await logUsage({
      userId: user.userId,
      eventType,
      eventData,
      timestamp: new Date(),
    });

    return {
      status: 200,
      jsonBody: { success: true },
    };
  } catch (error) {
    logger.error("Log analytics event failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      status: 500,
      jsonBody: { error: "Failed to log event" },
    };
  }
}

app.http("analyticsGet", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "analytics",
  handler: analyticsGetFunction,
});

app.http("analyticsLog", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "analytics/log",
  handler: analyticsLogFunction,
});
