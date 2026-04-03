/**
 * Webhook Authentication
 * Validates webhook signatures from Power Automate
 */

import * as crypto from "crypto";
import { logger } from "../utils/logger";

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "your-webhook-secret-key";

/**
 * Validate webhook signature
 */
export function validateWebhookSignature(
  payload: string,
  signature: string
): boolean {
  try {
    // Generate HMAC signature
    const hmac = crypto.createHmac("sha256", WEBHOOK_SECRET);
    hmac.update(payload);
    const expectedSignature = hmac.digest("hex");

    // Compare signatures using timing-safe comparison
    const isValid = crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );

    if (!isValid) {
      logger.warn("Invalid webhook signature");
    }

    return isValid;
  } catch (error) {
    logger.error("Webhook signature validation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Generate webhook signature for outgoing webhooks
 */
export function generateWebhookSignature(payload: string): string {
  const hmac = crypto.createHmac("sha256", WEBHOOK_SECRET);
  hmac.update(payload);
  return hmac.digest("hex");
}
