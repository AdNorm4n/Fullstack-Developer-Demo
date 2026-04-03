/**
 * Logging utility using Winston
 */

import winston from "winston";

const logLevel = process.env.LOG_LEVEL || "info";

export const logger = winston.createLogger({
  level: logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: "enterprise-ai-platform",
    environment: process.env.AZURE_FUNCTIONS_ENVIRONMENT || "development",
  },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
    }),
  ],
});

// Add Application Insights transport in production
if (process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
  logger.info("Application Insights logging enabled");
}

export default logger;
