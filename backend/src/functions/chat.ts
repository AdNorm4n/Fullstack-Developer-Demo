import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { validateJWT } from "../middleware/auth";
import { handleChat } from "../services/chatService";
import { logger } from "../utils/logger";

/**
 * Chat API Endpoint
 * Handles chat messages and returns AI-generated responses
 * 
 * POST /api/chat
 * Body: { message: string, conversationId?: string, userId: string }
 */
export async function chatFunction(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  const startTime = Date.now();
  
  try {
    // Validate JWT token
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

    // Parse request body
    const body = await request.json() as any;
    const { message, conversationId, context: userContext } = body;

    if (!message) {
      return {
        status: 400,
        jsonBody: { error: "Message is required" },
      };
    }

    logger.info("Processing chat request", {
      userId: user.userId,
      conversationId,
      messageLength: message.length,
    });

    // Handle chat request
    const response = await handleChat({
      message,
      conversationId,
      userId: user.userId,
      userEmail: user.email,
      userName: user.name,
      context: userContext,
    });

    const duration = Date.now() - startTime;
    logger.info("Chat request completed", {
      userId: user.userId,
      conversationId: response.conversationId,
      duration,
    });

    return {
      status: 200,
      jsonBody: response,
      headers: {
        "Content-Type": "application/json",
      },
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error("Chat request failed", {
      error: error instanceof Error ? error.message : String(error),
      duration,
    });

    return {
      status: 500,
      jsonBody: {
        error: "An error occurred processing your request",
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

app.http("chat", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "chat",
  handler: chatFunction,
});
