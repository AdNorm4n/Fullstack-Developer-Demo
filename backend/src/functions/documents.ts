import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { validateJWT } from "../middleware/auth";
import { searchDocuments } from "../services/documentService";
import { logger } from "../utils/logger";

/**
 * Documents Search API Endpoint
 * Searches SharePoint and OneDrive documents using Microsoft Graph
 * 
 * GET /api/documents/search?q=query&top=10
 */
export async function documentsSearchFunction(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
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

    // Get query parameters
    const query = request.query.get("q");
    const top = parseInt(request.query.get("top") || "10", 10);
    const fileTypes = request.query.get("fileTypes")?.split(",");

    if (!query) {
      return {
        status: 400,
        jsonBody: { error: "Query parameter 'q' is required" },
      };
    }

    logger.info("Processing document search", {
      userId: user.userId,
      query,
      top,
    });

    // Search documents
    const results = await searchDocuments({
      query,
      userId: user.userId,
      accessToken: token,
      top,
      fileTypes,
    });

    return {
      status: 200,
      jsonBody: results,
      headers: {
        "Content-Type": "application/json",
      },
    };
  } catch (error) {
    logger.error("Document search failed", {
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      status: 500,
      jsonBody: {
        error: "An error occurred searching documents",
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

app.http("documentsSearch", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "documents/search",
  handler: documentsSearchFunction,
});
