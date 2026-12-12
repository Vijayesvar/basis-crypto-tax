import { describe, expect, it } from "vitest";
import { classifyTransactions } from "@/lib/classify";
import { classificationCheck, questionFor } from "@/lib/classify/questions";
import type { CachedResult, PatternCache } from "@/lib/classify/llm";
import type { LlmBatchItem, LlmClassifier } from "@/lib/providers/types";
import { X, ctx, ctx_tx } from "./helpers";

const ETH = "native:ethereum";
const AERO = "erc20:ethereum:0x0000000000000000000000000000000000000a10";

function memCache(): PatternCache {
  const m = new Map<string, { result: CachedResult; model: string }>();
  return { get: async (k) => m.get(k) ?? null, set: async (k, result, model) => void m.set(k, { result, model }) };
}

class CountingLlm implements LlmClassifier {
  name = "mock";
  calls = 0;
  constructor(private respond: (items: LlmBatchItem[], call: number) => unknown) {}
  async classify(items: LlmBatchItem[]) {
    this.calls++;
    return this.respond(items, this.calls);
  }
}

const swapLike = (amt: string) => ctx_tx([
  { dir: "out", asset: ETH, sym: "ETH", amt, usd: "3000", cp: X },
  { dir: "in", asset: AERO, sym: "AERO", amt: "1000", usd: "2990", cp: X },
], { toAddress: X, methodSig: "0x12345678" });

const opts = (llm: LlmClassifier, cache = memCache()) => ({ llm, cache, modelFast: "fast", modelSmart: "smart", maxPerCall: 20, deadline: Date.now() + 10000 });

describe("LLM classifier (BUILD_SPEC 18.2)", () => {
  it("pattern cache: two identical swaps produce one LLM call", async () => {
    const llm = new CountingLlm((items) => ({ results: items.map((i) => ({ txRef: i.txRef, category: "swap", confidence: 0.92, rationale: "Swapped 1 ETH for 1,000 AERO on a DEX." })) }));
    const cache = memCache();
    const a = swapLike("1");
    const b = swapLike("2");
    const out = await classifyTransactions([a], ctx(), opts(llm, cache));
    const out2 = await classifyTransactions([b], ctx(), opts(llm, cache));
    expect(llm.calls).toBe(1);
    expect(out.get(a.id)!.result.category).toBe("swap");
    expect(out2.get(b.id)!.result.category).toBe("swap");
    expect(out2.get(b.id)!.result.rationale).toContain("2 ETH");
  });

  it("identical patterns in one batch are sent once", async () => {
    const llm = new CountingLlm((items) => ({ results: items.map((i) => ({ txRef: i.txRef, category: "swap", confidence: 0.92, rationale: "A swap." })) }));
    const seen: number[] = [];
    const spy = new CountingLlm((items) => { seen.push(items.length); return llm.classify(items).then(() => ({ results: items.map((i) => ({ txRef: i.txRef, category: "swap", confidence: 0.92, rationale: "A swap." })) })); });
    await classifyTransactions([swapLike("1"), swapLike("3")], ctx(), opts(spy));
    expect(spy.calls).toBe(1);
    expect(seen[0]).toBe(1);
  });

  it("malformed output is retried once, then becomes a question", async () => {
    const llm = new CountingLlm(() => ({ results: [{ txRef: "t_0", category: "not-a-category" }] }));
    const t = swapLike("5");
    const out = await classifyTransactions([t], ctx(), opts(llm));
    expect(llm.calls).toBe(2);
    const o = out.get(t.id)!;
    expect(o.result.confidence).toBe(0);
    expect(o.result.rationale.length).toBeGreaterThan(0);
    const q = questionFor(t, o.result, o.guess, ctx());
    expect(q).not.toBeNull();
    expect(q!.options.some((x) => x.notSure)).toBe(true);
  });

  it("low confidence escalates to the smart model once", async () => {
    const models: string[] = [];
    const llm: LlmClassifier = {
      name: "mock",
      async classify(items, model) {
        models.push(model);
        return { results: items.map((i) => ({ txRef: i.txRef, category: model === "fast" ? "unknown" : "lp_deposit", confidence: model === "fast" ? 0.3 : 0.9, rationale: "Added liquidity." })) };
      },
    };
    const t = swapLike("7");
    const out = await classifyTransactions([t], ctx(), opts(llm));
    expect(models).toEqual(["fast", "smart"]);
    expect(out.get(t.id)!.result.category).toBe("lp_deposit");
    expect(out.get(t.id)!.result.model).toBe("smart");
  });

  it("classification_check offers likely categories plus Not sure", () => {
    const t = swapLike("1");
    const q = classificationCheck(t, { category: "swap", confidence: 0.7, rationale: "x", source: "llm", ruleId: null, model: "fast", details: {}, questionForUser: "Was this a swap?" }, null);
    expect(q.options.length).toBeGreaterThanOrEqual(3);
    expect(q.options.at(-1)!.notSure).toBe(true);
  });
});
