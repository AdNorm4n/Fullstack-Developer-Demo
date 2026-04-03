# AI Service Integration Examples

## Overview
This document provides examples of integrating Azure OpenAI Service with the Enterprise AI Platform.

## Azure OpenAI Configuration

### Environment Setup
```bash
# Required environment variables
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
AZURE_OPENAI_API_KEY=your-api-key
AZURE_OPENAI_DEPLOYMENT_NAME=gpt-4
AZURE_OPENAI_EMBEDDING_DEPLOYMENT=text-embedding-ada-002
```

### Deployment Models
- **GPT-4**: Conversational AI and complex reasoning
- **GPT-3.5-Turbo**: Faster responses for simple queries
- **text-embedding-ada-002**: Semantic search and document embeddings

## Use Cases

### 1. Conversational AI with Context

**Scenario:** User asks questions about company documents

```typescript
import { AzureOpenAI } from "@azure/openai";

async function handleConversationalQuery(
  userQuery: string,
  documentContext: string,
  conversationHistory: Array<{ role: string; content: string }>
) {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "gpt-4",
  });

  const messages = [
    {
      role: "system",
      content: `You are an AI assistant helping employees find information. 
      Use the following document context to answer questions accurately:
      
      ${documentContext}
      
      If the answer isn't in the context, say so clearly.`,
    },
    ...conversationHistory,
    {
      role: "user",
      content: userQuery,
    },
  ];

  const response = await client.chat.completions.create({
    model: "gpt-4",
    messages: messages as any,
    temperature: 0.7,
    max_tokens: 2000,
  });

  return response.choices[0].message.content;
}
```

### 2. Document Summarization

**Scenario:** Automatically summarize uploaded documents

```typescript
async function summarizeDocument(documentText: string): Promise<string> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "gpt-4",
  });

  const response = await client.chat.completions.create({
    model: "gpt-4",
    messages: [
      {
        role: "system",
        content:
          "You are a professional document summarizer. Create concise, accurate summaries.",
      },
      {
        role: "user",
        content: `Please summarize the following document in 3-5 bullet points:\n\n${documentText}`,
      },
    ],
    temperature: 0.3, // Lower temperature for more consistent summaries
    max_tokens: 500,
  });

  return response.choices[0].message.content || "";
}
```

### 3. Semantic Search with Embeddings

**Scenario:** Find relevant documents based on semantic similarity

```typescript
import { AzureOpenAI } from "@azure/openai";
import { CosmosClient } from "@azure/cosmos";

interface DocumentEmbedding {
  id: string;
  documentId: string;
  fileName: string;
  embedding: number[];
  text: string;
}

async function generateEmbedding(text: string): Promise<number[]> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "text-embedding-ada-002",
  });

  const response = await client.embeddings.create({
    model: "text-embedding-ada-002",
    input: text,
  });

  return response.data[0].embedding;
}

async function semanticSearch(
  query: string,
  topK: number = 5
): Promise<DocumentEmbedding[]> {
  // Generate embedding for query
  const queryEmbedding = await generateEmbedding(query);

  // Retrieve all document embeddings from Cosmos DB
  const cosmosClient = new CosmosClient({
    endpoint: process.env.COSMOS_DB_ENDPOINT!,
    key: process.env.COSMOS_DB_KEY!,
  });

  const container = cosmosClient
    .database("EnterpriseAI")
    .container("DocumentEmbeddings");

  const { resources } = await container.items.query("SELECT * FROM c").fetchAll();

  // Calculate cosine similarity
  const results = resources.map((doc: DocumentEmbedding) => ({
    ...doc,
    similarity: cosineSimilarity(queryEmbedding, doc.embedding),
  }));

  // Sort and return top results
  results.sort((a, b) => b.similarity - a.similarity);
  return results.slice(0, topK);
}

function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
  const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
  const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
  return dotProduct / (magnitudeA * magnitudeB);
}
```

### 4. Intent Classification

**Scenario:** Classify user queries to route to appropriate handlers

```typescript
interface IntentResult {
  intent:
    | "document_search"
    | "general_question"
    | "technical_support"
    | "escalation"
    | "unknown";
  confidence: number;
  entities?: Record<string, string>;
}

async function classifyIntent(userQuery: string): Promise<IntentResult> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "gpt-4",
  });

  const response = await client.chat.completions.create({
    model: "gpt-4",
    messages: [
      {
        role: "system",
        content: `You are an intent classifier. Classify user queries into one of these categories:
- document_search: User wants to find or access documents
- general_question: General information questions
- technical_support: Technical issues or how-to questions
- escalation: User wants to speak to a human
- unknown: Cannot determine intent

Respond ONLY with JSON in this format:
{
  "intent": "category_name",
  "confidence": 0.95,
  "entities": {"key": "value"}
}`,
      },
      {
        role: "user",
        content: userQuery,
      },
    ],
    temperature: 0.1,
    max_tokens: 200,
    response_format: { type: "json_object" },
  });

  const result = JSON.parse(response.choices[0].message.content || "{}");
  return result as IntentResult;
}
```

### 5. Content Moderation

**Scenario:** Filter inappropriate content before processing

```typescript
async function moderateContent(text: string): Promise<boolean> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "gpt-4",
  });

  const response = await client.chat.completions.create({
    model: "gpt-4",
    messages: [
      {
        role: "system",
        content: `You are a content moderator. Analyze the text and determine if it contains:
- Profanity or offensive language
- Personal attacks or harassment
- Sensitive personal information (SSN, credit cards, etc.)
- Inappropriate requests

Respond with JSON: {"safe": true/false, "reason": "explanation"}`,
      },
      {
        role: "user",
        content: text,
      },
    ],
    temperature: 0.1,
    max_tokens: 100,
    response_format: { type: "json_object" },
  });

  const result = JSON.parse(response.choices[0].message.content || "{}");
  return result.safe;
}
```

### 6. Streaming Responses

**Scenario:** Stream AI responses for better UX

```typescript
async function* streamChatResponse(
  userQuery: string
): AsyncGenerator<string, void, unknown> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "gpt-4",
  });

  const stream = await client.chat.completions.create({
    model: "gpt-4",
    messages: [
      {
        role: "system",
        content: "You are a helpful AI assistant.",
      },
      {
        role: "user",
        content: userQuery,
      },
    ],
    stream: true,
    temperature: 0.7,
    max_tokens: 2000,
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) {
      yield content;
    }
  }
}

// Usage in Azure Function
async function streamingChatHandler(req, res) {
  const { query } = req.body;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  for await (const chunk of streamChatResponse(query)) {
    res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
  }

  res.write("data: [DONE]\n\n");
  res.end();
}
```

## Best Practices

### 1. Token Management
```typescript
// Estimate tokens before API call to avoid costly requests
function estimateTokens(text: string): number {
  // Rough estimation: 1 token ≈ 4 characters
  return Math.ceil(text.length / 4);
}

// Truncate context if too long
function truncateContext(context: string, maxTokens: number = 4000): string {
  const estimatedTokens = estimateTokens(context);
  if (estimatedTokens <= maxTokens) {
    return context;
  }

  const ratio = maxTokens / estimatedTokens;
  const targetLength = Math.floor(context.length * ratio);
  return context.substring(0, targetLength) + "...";
}
```

### 2. Caching
```typescript
import { createHash } from "crypto";

const responseCache = new Map<string, { response: string; timestamp: number }>();
const CACHE_TTL = 3600000; // 1 hour

async function getCachedResponse(
  prompt: string,
  generateFn: () => Promise<string>
): Promise<string> {
  const cacheKey = createHash("sha256").update(prompt).digest("hex");
  const cached = responseCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.response;
  }

  const response = await generateFn();
  responseCache.set(cacheKey, { response, timestamp: Date.now() });
  return response;
}
```

### 3. Error Handling and Retry Logic
```typescript
async function callOpenAIWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3
): Promise<T> {
  let lastError;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      // Don't retry on client errors (4xx)
      if (error.status >= 400 && error.status < 500) {
        throw error;
      }

      // Exponential backoff
      const delay = Math.pow(2, i) * 1000;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}
```

### 4. Cost Monitoring
```typescript
interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCost: number;
}

function calculateCost(usage: any, model: string): number {
  // GPT-4 pricing (as of 2024)
  const pricing = {
    "gpt-4": {
      prompt: 0.03 / 1000, // $0.03 per 1K prompt tokens
      completion: 0.06 / 1000, // $0.06 per 1K completion tokens
    },
    "gpt-3.5-turbo": {
      prompt: 0.0015 / 1000,
      completion: 0.002 / 1000,
    },
  };

  const modelPricing = pricing[model] || pricing["gpt-4"];

  return (
    usage.prompt_tokens * modelPricing.prompt +
    usage.completion_tokens * modelPricing.completion
  );
}

async function trackTokenUsage(
  userId: string,
  usage: any,
  model: string
): Promise<void> {
  const cost = calculateCost(usage, model);

  // Log to database
  await logUsage({
    userId,
    eventType: "ai_request",
    eventData: {
      model,
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens,
      estimatedCost: cost,
    },
    timestamp: new Date(),
  });
}
```

## Integration with Microsoft 365

### Combining Graph API and OpenAI
```typescript
async function intelligentDocumentSearch(
  query: string,
  userId: string,
  accessToken: string
): Promise<string> {
  // 1. Use semantic search to find relevant documents
  const relevantDocs = await semanticSearch(query, 3);

  // 2. Fetch document content from SharePoint
  const graphClient = getGraphClient(accessToken);
  const documentContents = await Promise.all(
    relevantDocs.map(async (doc) => {
      const content = await graphClient
        .api(`/drives/${doc.driveId}/items/${doc.itemId}/content`)
        .get();
      return { title: doc.fileName, content };
    })
  );

  // 3. Use OpenAI to synthesize answer from documents
  const context = documentContents
    .map((doc) => `Document: ${doc.title}\n${doc.content}`)
    .join("\n\n");

  const answer = await handleConversationalQuery(query, context, []);

  return answer;
}
```

## Performance Optimization

### Parallel Processing
```typescript
async function processMultipleQueries(
  queries: string[]
): Promise<Map<string, string>> {
  const results = await Promise.all(
    queries.map(async (query) => {
      const response = await generateAIResponse([{ role: "user", content: query }]);
      return { query, response };
    })
  );

  return new Map(results.map((r) => [r.query, r.response]));
}
```

### Batch Embedding Generation
```typescript
async function generateBatchEmbeddings(texts: string[]): Promise<number[][]> {
  const client = new AzureOpenAI({
    endpoint: process.env.AZURE_OPENAI_ENDPOINT!,
    apiKey: process.env.AZURE_OPENAI_API_KEY!,
    deployment: "text-embedding-ada-002",
  });

  // Process in batches of 16 (API limit)
  const batchSize = 16;
  const embeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const response = await client.embeddings.create({
      model: "text-embedding-ada-002",
      input: batch,
    });

    embeddings.push(...response.data.map((d) => d.embedding));
  }

  return embeddings;
}
```
