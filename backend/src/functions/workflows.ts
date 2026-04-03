import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { validateWebhookSignature } from "../middleware/webhookAuth";
import { processWorkflowEvent } from "../services/workflowService";
import { logger } from "../utils/logger";

/**
 * Workflow Webhook Endpoint
 * Receives events from Power Automate flows
 * 
 * POST /api/workflows/webhook
 * Body: { eventType: string, data: any }
 * Headers: X-Webhook-Signature for verification
 */
export async function workflowWebhookFunction(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  try {
    // Validate webhook signature
    const signature = request.headers.get("x-webhook-signature");
    const body = await request.text();

    if (!signature || !validateWebhookSignature(body, signature)) {
      logger.warn("Invalid webhook signature", {
        hasSignature: !!signature,
      });

      return {
        status: 401,
        jsonBody: { error: "Invalid signature" },
      };
    }

    // Parse body
    const payload = JSON.parse(body) as any;
    const { eventType, data } = payload;

    if (!eventType) {
      return {
        status: 400,
        jsonBody: { error: "eventType is required" },
      };
    }

    logger.info("Processing workflow webhook", {
      eventType,
    });

    // Process workflow event
    const result = await processWorkflowEvent({
      eventType,
      data,
      timestamp: new Date(),
    });

    return {
      status: 200,
      jsonBody: {
        success: true,
        result,
      },
    };
  } catch (error) {
    logger.error("Workflow webhook processing failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      status: 500,
      jsonBody: {
        error: "Failed to process webhook",
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

/**
 * Workflow Trigger Endpoint
 * Triggers a Power Automate flow from the application
 * 
 * POST /api/workflows/trigger
 * Body: { flowId: string, data: any }
 */
export async function workflowTriggerFunction(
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

    const body = await request.json() as any;
    const { flowId, data } = body;

    if (!flowId) {
      return {
        status: 400,
        jsonBody: { error: "flowId is required" },
      };
    }

    logger.info("Triggering workflow", {
      flowId,
    });

    // In a real implementation, this would call Power Automate API
    // For now, return a mock response
    return {
      status: 200,
      jsonBody: {
        success: true,
        flowId,
        runId: `run_${Date.now()}`,
        status: "Running",
      },
    };
  } catch (error) {
    logger.error("Workflow trigger failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      status: 500,
      jsonBody: { error: "Failed to trigger workflow" },
    };
  }
}

app.http("workflowWebhook", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "workflows/webhook",
  handler: workflowWebhookFunction,
});

app.http("workflowTrigger", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "workflows/trigger",
  handler: workflowTriggerFunction,
});
