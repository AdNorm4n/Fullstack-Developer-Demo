/**
 * Chat Service
 * Handles chat message processing and AI response generation
 */

import { AzureOpenAI } from "@azure/openai";
import { CosmosClient } from "@azure/cosmos";
import { getConfig } from "../config";
import { logger } from "../utils/logger";
import { v4 as uuidv4 } from "uuid";

interface ChatRequest {
  message: string;
  conversationId?: string;
  userId: string;
  userEmail: string;
  userName: string;
  context?: Record<string, any>;
}

interface ChatResponse {
  message: string;
  conversationId: string;
  messageId: string;
  timestamp: Date;
  sources?: Array<{
    title: string;
    url: string;
    snippet: string;
  }>;
}

let openaiClient: AzureOpenAI | null = null;
let cosmosClient: CosmosClient | null = null;

/**
 * Initialize OpenAI client
 */
async function getOpenAIClient(): Promise<AzureOpenAI> {
  if (!openaiClient) {
    const config = await getConfig();
    openaiClient = new AzureOpenAI({
      endpoint: config.openai.endpoint,
      apiKey: config.openai.apiKey,
      deployment: config.openai.deploymentName,
      apiVersion: "2024-08-01-preview",
    });
  }
  return openaiClient;
}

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
 * Get conversation history from Cosmos DB
 */
async function getConversationHistory(
  conversationId: string,
  userId: string
): Promise<Array<{ role: string; content: string }>> {
  try {
    const config = await getConfig();
    const client = await getCosmosClient();
    const container = client
      .database(config.cosmosDb.databaseName)
      .container(config.cosmosDb.containers.conversations);

    const querySpec = {
      query: "SELECT c.role, c.content FROM c WHERE c.conversationId = @conversationId AND c.userId = @userId ORDER BY c.timestamp ASC",
      parameters: [
        { name: "@conversationId", value: conversationId },
        { name: "@userId", value: userId },
      ],
    };

    const { resources } = await container.items.query(querySpec).fetchAll();
    return resources;
  } catch (error) {
    logger.error("Failed to retrieve conversation history", {
      conversationId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/**
 * Save message to conversation history
 */
async function saveMessage(
  conversationId: string,
  userId: string,
  role: string,
  content: string,
  messageId: string
): Promise<void> {
  try {
    const config = await getConfig();
    const client = await getCosmosClient();
    const container = client
      .database(config.cosmosDb.databaseName)
      .container(config.cosmosDb.containers.conversations);

    await container.items.create({
      id: messageId,
      conversationId,
      userId,
      role,
      content,
      timestamp: new Date().toISOString(),
      partitionKey: userId,
    });
  } catch (error) {
    logger.error("Failed to save message", {
      conversationId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Generate AI response using Azure OpenAI
 */
async function generateAIResponse(
  messages: Array<{ role: string; content: string }>,
  systemPrompt?: string
): Promise<string> {
  const client = await getOpenAIClient();
  const config = await getConfig();

  const chatMessages = [
    {
      role: "system",
      content: systemPrompt || "You are a helpful AI assistant integrated into the Microsoft 365 ecosystem. Provide accurate, concise, and professional responses.",
    },
    ...messages,
  ];

  const response = await client.chat.completions.create({
    model: config.openai.deploymentName,
    messages: chatMessages as any,
    temperature: config.openai.temperature,
    max_tokens: config.openai.maxTokens,
  });

  return response.choices[0]?.message?.content || "I apologize, but I couldn't generate a response.";
}

/**
 * Handle chat request
 */
export async function handleChat(request: ChatRequest): Promise<ChatResponse> {
  const startTime = Date.now();
  const conversationId = request.conversationId || uuidv4();
  const userMessageId = uuidv4();
  const assistantMessageId = uuidv4();

  try {
    // Get conversation history
    const history = await getConversationHistory(conversationId, request.userId);

    // Add user message to history
    history.push({
      role: "user",
      content: request.message,
    });

    // Save user message
    await saveMessage(
      conversationId,
      request.userId,
      "user",
      request.message,
      userMessageId
    );

    // Generate AI response
    const systemPrompt = `You are an AI assistant for ${request.userName} (${request.userEmail}) in their enterprise environment. 
Provide helpful, accurate, and professional responses. 
${request.context ? `Context: ${JSON.stringify(request.context)}` : ""}`;

    const aiResponse = await generateAIResponse(history, systemPrompt);

    // Save assistant message
    await saveMessage(
      conversationId,
      request.userId,
      "assistant",
      aiResponse,
      assistantMessageId
    );

    const duration = Date.now() - startTime;
    logger.info("Chat response generated", {
      conversationId,
      userId: request.userId,
      messageLength: aiResponse.length,
      duration,
    });

    return {
      message: aiResponse,
      conversationId,
      messageId: assistantMessageId,
      timestamp: new Date(),
    };
  } catch (error) {
    logger.error("Chat handling failed", {
      conversationId,
      userId: request.userId,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
