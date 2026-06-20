// ── LLM Client ──
// Wraps LangChain's ChatOpenAI configured for OpenRouter.
// Pure functions — settings injected, no chrome dependency.

import { ChatOpenAI } from "@langchain/openai";
import type { BaseMessage } from "@langchain/core/messages";

const TIMEOUT_MS = 60_000;

export interface LlmConfig {
  apiKey: string;
  model: string;
}

export function createClient(config: LlmConfig): ChatOpenAI {
  return new ChatOpenAI({
    apiKey: config.apiKey,
    model: config.model,
    configuration: {
      baseURL: "https://openrouter.ai/api/v1",
    },
    temperature: 0.3,
    maxRetries: 2,
    timeout: TIMEOUT_MS,
    maxTokens: 512,
  });
}

/** Simple chat — returns string content */
export async function chat(
  config: LlmConfig,
  messages: BaseMessage[]
): Promise<string> {
  const client = createClient(config);
  const response = await client.invoke(messages);
  return typeof response.content === "string"
    ? response.content
    : JSON.stringify(response.content);
}
