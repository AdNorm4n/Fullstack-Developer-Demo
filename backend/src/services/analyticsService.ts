/**
 * Analytics Service
 * Handles usage analytics and logging
 */

import { CosmosClient } from "@azure/cosmos";
import { getConfig } from "../config";
import { logger } from "../utils/logger";
import { v4 as uuidv4 } from "uuid";

interface UsageEvent {
  userId: string;
  eventType: string;
  eventData?: Record<string, any>;
  timestamp: Date;
}

interface AnalyticsQuery {
  userId?: string;
  timeRange: string;
}

interface AnalyticsResult {
  totalInteractions: number;
  uniqueUsers: number;
  averageResponseTime: number;
  topQueries: Array<{ query: string; count: number }>;
  userActivity: Array<{ date: string; count: number }>;
}

let cosmosClient: CosmosClient | null = null;

/**
 * Initialize Cosmos DB client
 */
async function getCosmosClient(): Promise<CosmosClient> {
  if (!cosmosClient) {
    const config = await getConfig();
    cosmosClient = new CosmosClient({
      endpoint: config.cosmosDb.endpoint,
      key: config.cosmosDb.key,
    });
  }
  return cosmosClient;
}

/**
 * Log a usage event
 */
export async function logUsage(event: UsageEvent): Promise<void> {
  try {
    const config = await getConfig();
    const client = await getCosmosClient();
    const container = client
      .database(config.cosmosDb.databaseName)
      .container(config.cosmosDb.containers.analytics);

    await container.items.create({
      id: uuidv4(),
      userId: event.userId,
      eventType: event.eventType,
      eventData: event.eventData,
      timestamp: event.timestamp.toISOString(),
      partitionKey: event.userId,
    });

    logger.info("Usage event logged", {
      userId: event.userId,
      eventType: event.eventType,
    });
  } catch (error) {
    logger.error("Failed to log usage event", {
      userId: event.userId,
      eventType: event.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Get analytics data
 */
export async function getAnalytics(
  query: AnalyticsQuery
): Promise<AnalyticsResult> {
  try {
    const config = await getConfig();
    const client = await getCosmosClient();
    const container = client
      .database(config.cosmosDb.databaseName)
      .container(config.cosmosDb.containers.analytics);

    // Parse time range
    const now = new Date();
    const timeRangeMs = parseTimeRange(query.timeRange);
    const startDate = new Date(now.getTime() - timeRangeMs);

    // Build query
    let querySpec;
    if (query.userId) {
      querySpec = {
        query:
          "SELECT * FROM c WHERE c.userId = @userId AND c.timestamp >= @startDate",
        parameters: [
          { name: "@userId", value: query.userId },
          { name: "@startDate", value: startDate.toISOString() },
        ],
      };
    } else {
      querySpec = {
        query: "SELECT * FROM c WHERE c.timestamp >= @startDate",
        parameters: [{ name: "@startDate", value: startDate.toISOString() }],
      };
    }

    const { resources } = await container.items.query(querySpec).fetchAll();

    // Process analytics
    const uniqueUsers = new Set(resources.map((r: any) => r.userId)).size;
    const totalInteractions = resources.length;

    // Calculate average response time
    const responseTimes = resources
      .filter((r: any) => r.eventData?.responseTime)
      .map((r: any) => r.eventData.responseTime);
    const averageResponseTime =
      responseTimes.length > 0
        ? responseTimes.reduce((a: any, b: any) => a + b, 0) / responseTimes.length
        : 0;

    // Get top queries
    const queries = resources
      .filter((r: any) => r.eventType === "chat" && r.eventData?.query)
      .map((r: any) => r.eventData.query);
    const queryCount = new Map<string, number>();
    queries.forEach((q: string) => {
      queryCount.set(q, (queryCount.get(q) || 0) + 1);
    });
    const topQueries = Array.from(queryCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([query, count]) => ({ query, count }));

    // Get user activity by date
    const activityByDate = new Map<string, number>();
    resources.forEach((r: any) => {
      const date = new Date(r.timestamp).toISOString().split("T")[0];
      activityByDate.set(date, (activityByDate.get(date) || 0) + 1);
    });
    const userActivity = Array.from(activityByDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));

    logger.info("Analytics retrieved", {
      userId: query.userId,
      timeRange: query.timeRange,
      totalInteractions,
    });

    return {
      totalInteractions,
      uniqueUsers,
      averageResponseTime,
      topQueries,
      userActivity,
    };
  } catch (error) {
    logger.error("Failed to get analytics", {
      userId: query.userId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Parse time range string to milliseconds
 */
function parseTimeRange(timeRange: string): number {
  const match = timeRange.match(/^(\d+)([hdwm])$/);
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000; // Default 7 days
  }

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case "h":
      return value * 60 * 60 * 1000;
    case "d":
      return value * 24 * 60 * 60 * 1000;
    case "w":
      return value * 7 * 24 * 60 * 60 * 1000;
    case "m":
      return value * 30 * 24 * 60 * 60 * 1000;
    default:
      return 7 * 24 * 60 * 60 * 1000;
  }
}
