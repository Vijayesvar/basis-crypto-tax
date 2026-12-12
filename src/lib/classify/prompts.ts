import { CATEGORIES } from "@/lib/tax/types";

export const SYSTEM_PROMPT = `You classify cryptocurrency transactions into categories for a tax reconciliation tool.
You receive structured transaction legs. You never calculate amounts, prices, dates or gains.
Choose exactly one category per transaction from the allowed list.
Be conservative: if the evidence does not clearly support a category, use "unknown" with a low confidence and write a short question the user can answer.
Transfers to addresses that are not listed as the user's own wallets are never "self_transfer" unless the legs show the same asset arriving back in an own wallet.
Do not give tax advice or recommendations. Rationale must describe what happened in plain language.
Return results only via the classify_transactions tool.`;

export const CLASSIFY_TOOL = {
  name: "classify_transactions",
  description: "Return one classification per transaction.",
  input_schema: {
    type: "object" as const,
    properties: {
      results: {
        type: "array",
        items: {
          type: "object",
          properties: {
            txRef: { type: "string" },
            category: { type: "string", enum: [...CATEGORIES] },
            confidence: { type: "number", minimum: 0, maximum: 1 },
            rationale: { type: "string", description: "One or two plain-English sentences for a non-expert user. No tax advice, no recommendations." },
            questionForUser: { type: "string", description: "Only if confidence < 0.85: one short question the user can answer to resolve it." },
          },
          required: ["txRef", "category", "confidence", "rationale"],
        },
      },
    },
    required: ["results"],
  },
};
