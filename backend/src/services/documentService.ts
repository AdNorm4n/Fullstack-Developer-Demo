/**
 * Document Service
 * Handles document search using Microsoft Graph API
 */

import { Client } from "@microsoft/microsoft-graph-client";
import { logger } from "../utils/logger";

interface SearchRequest {
  query: string;
  userId: string;
  accessToken: string;
  top?: number;
  fileTypes?: string[];
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  fileType: string;
  lastModified: Date;
  author: string;
}

interface SearchResponse {
  results: SearchResult[];
  totalCount: number;
}

/**
 * Initialize Microsoft Graph client
 */
function getGraphClient(accessToken: string): Client {
  return Client.init({
    authProvider: (done) => {
      done(null, accessToken);
    },
  });
}

/**
 * Search documents using Microsoft Graph
 */
export async function searchDocuments(
  request: SearchRequest
): Promise<SearchResponse> {
  try {
    const client = getGraphClient(request.accessToken);

    // Build search query
    const searchBody = {
      requests: [
        {
          entityTypes: ["driveItem"],
          query: {
            queryString: request.query,
          },
          from: 0,
          size: request.top || 10,
        },
      ],
    };

    // Execute search
    const response = await client.api("/search/query").post(searchBody);

    // Process results
    const hits = response.value[0]?.hitsContainers[0]?.hits || [];
    const results: SearchResult[] = hits.map((hit: any) => {
      const resource = hit.resource;
      return {
        title: resource.name || "Untitled",
        url: resource.webUrl || "",
        snippet: hit.summary || "",
        fileType: resource.file?.mimeType || "unknown",
        lastModified: new Date(resource.lastModifiedDateTime),
        author: resource.lastModifiedBy?.user?.displayName || "Unknown",
      };
    });

    // Filter by file types if specified
    const filteredResults = request.fileTypes
      ? results.filter((r) =>
          request.fileTypes!.some((type) => r.fileType.includes(type))
        )
      : results;

    logger.info("Document search completed", {
      userId: request.userId,
      query: request.query,
      resultsCount: filteredResults.length,
    });

    return {
      results: filteredResults,
      totalCount: filteredResults.length,
    };
  } catch (error) {
    logger.error("Document search failed", {
      userId: request.userId,
      query: request.query,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Get document content
 */
export async function getDocumentContent(
  driveId: string,
  itemId: string,
  accessToken: string
): Promise<string> {
  try {
    const client = getGraphClient(accessToken);
    const response = await client
      .api(`/drives/${driveId}/items/${itemId}/content`)
      .get();

    return response;
  } catch (error) {
    logger.error("Failed to get document content", {
      driveId,
      itemId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
