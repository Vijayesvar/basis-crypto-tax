import { CONFIDENCE_AUTO } from "@/config/app";
import { classifyWithLlm, type LlmRunOptions } from "./llm";
import { matchBridges, matchExchangeTransfers } from "./match";
import { RULES, runRules } from "./rules";
import type { ClassifyContext, ClassifyTx, ClassResult, Pair } from "./types";

export function buildPairs(txs: ClassifyTx[], ctx: Pick<ClassifyContext, "own" | "registry">): Map<string, Pair> {
  const pairs = matchExchangeTransfers(txs, ctx.own);
  for (const [k, v] of matchBridges(txs, ctx.registry, pairs)) pairs.set(k, v);
  return pairs;
}

/** Assets that R2 marks as spam anywhere; their later outbound moves are spam too. */
export function findSpamAssets(txs: ClassifyTx[], ctx: ClassifyContext): Set<string> {
  const r2 = RULES.find((r) => r.id === "R2")!;
  const spam = new Set<string>();
  for (const tx of txs) {
    const res = r2.run(tx, { ...ctx, spamAssets: new Set() });
    if (res) for (const m of tx.movements) spam.add(m.assetKey);
  }
  return spam;
}

export interface ClassifyOutcome {
  result: ClassResult;
  guess: ClassResult | null;
}

/** Rules first, then the LLM for anything below CONFIDENCE_AUTO (except R12/R13, which go straight to questions). */
export async function classifyTransactions(txs: ClassifyTx[], ctx: ClassifyContext, llm: LlmRunOptions): Promise<Map<string, ClassifyOutcome>> {
  const out = new Map<string, ClassifyOutcome>();
  const leftovers: { tx: ClassifyTx; guess: ClassResult | null }[] = [];
  for (const tx of txs) {
    const r = runRules(tx, ctx);
    if (r && (r.confidence >= CONFIDENCE_AUTO || r.questionKind)) out.set(tx.id, { result: r, guess: r });
    else leftovers.push({ tx, guess: r });
  }
  const llmResults = await classifyWithLlm(leftovers, ctx, llm);
  for (const l of leftovers) {
    const r = llmResults.get(l.tx.id);
    if (r) out.set(l.tx.id, { result: r, guess: l.guess });
  }
  return out;
}

export * from "./types";
