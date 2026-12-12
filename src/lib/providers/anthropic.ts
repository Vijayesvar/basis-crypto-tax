import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/config/env";
import { CLASSIFY_TOOL, SYSTEM_PROMPT } from "@/lib/classify/prompts";
import type { LlmBatchItem, LlmClassifier } from "./types";

export class AnthropicClassifier implements LlmClassifier {
  readonly name = "anthropic";
  private client = new Anthropic({ apiKey: env.anthropicKey, timeout: 12000, maxRetries: 1 });

  async classify(items: LlmBatchItem[], model: string): Promise<unknown> {
    const res = await this.client.messages.create({
      model,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: [CLASSIFY_TOOL],
      tool_choice: { type: "tool", name: CLASSIFY_TOOL.name },
      messages: [{ role: "user", content: JSON.stringify({ transactions: items.map((i) => i.payload) }) }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    return block && block.type === "tool_use" ? block.input : null;
  }
}
