/**
 * LLM fallback for transactions the rules can't classify with high confidence.
 * The model only returns category, confidence, rationale and an optional question. No amounts, ever.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { CONFIDENCE_AUTO } from "@/config/app";
import { assetFamily, isFiat } from "@/config/assets";
import { fmtAmount, usd } from "@/lib/util/decimal";
import { CATEGORIES, type Category } from "@/lib/tax/types";
import type { LlmClassifier } from "@/lib/providers/types";
import { counterpartyLabel, walletLabel } from "./describe";
import type { ClassifyContext, ClassifyTx, ClassResult } from "./types";

export const LlmResultSchema = z.object({
  results: z.array(
    z.object({
      txRef: z.string(),
      category: z.enum(CATEGORIES),
      confidence: z.number().min(0).max(1),
      rationale: z.string().min(1),
      questionForUser: z.string().optional(),
    }),
  ),
});
type LlmItem = z.infer<typeof LlmResultSchema>["results"][number];

export interface PatternCache {
  get(key: string): Promise<{ result: CachedResult; model: string } | null>;
  set(key: string, result: CachedResult, model: string): Promise<void>;
}
export interface CachedResult {
  category: Category;
  confidence: number;
  rationaleTemplate: string;
  questionForUser?: string;
}

function sortedLegs(tx: ClassifyTx) {
  return tx.movements
    .filter((m) => !isFiat(m.assetKey))
    .map((m) => ({ m, shape: `${m.direction}:${assetFamily(m.assetKey)}` }))
    .sort((a, b) => (a.shape < b.shape ? -1 : a.shape > b.shape ? 1 : 0));
}

/** sha256(chain + registryLabel|contractAddress + methodSig + sorted leg shape [direction:family]) */
export function patternKey(tx: ClassifyTx, ctx: ClassifyContext, prefix = ""): string {
  const reg = ctx.registry.get(tx.chain, tx.toAddress);
  const target = reg?.label ?? tx.toAddress ?? "";
  const shape = sortedLegs(tx).map((l) => l.shape).join(",");
  return prefix + createHash("sha256").update(`${tx.chain}|${target}|${tx.methodSig ?? ""}|${shape}`).digest("hex");
}

/** Replace this tx's amounts and symbols with placeholders so the rationale can be reused for identical patterns. */
export function toTemplate(text: string, tx: ClassifyTx): string {
  const legs = sortedLegs(tx);
  const subs = new Map<string, string>();
  legs.forEach((l, i) => {
    for (const a of [fmtAmount(l.m.amount), l.m.amount.toFixed()]) if (!subs.has(a)) subs.set(a, `{{amount_${i}}}`);
    if (!subs.has(l.m.symbol)) subs.set(l.m.symbol, `{{symbol_${i}}}`);
  });
  const keys = [...subs.keys()].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!keys.length) return text;
  const esc = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // One pass, whole tokens only, so "1" never matches inside "1,000" or inside a placeholder.
  const re = new RegExp(`(?<![\\w.,])(${esc.join("|")})(?![\\w]|[.,]\\d)`, "g");
  return text.replace(re, (m) => subs.get(m) ?? m);
}

export function fromTemplate(template: string, tx: ClassifyTx): string {
  const legs = sortedLegs(tx);
  return template.replace(/\{\{(amount|symbol)_(\d+)\}\}/g, (_, kind: string, idx: string) => {
    const l = legs[Number(idx)];
    if (!l) return "";
    return kind === "amount" ? fmtAmount(l.m.amount) : l.m.symbol;
  });
}

/** Model input, built in code. Amounts as strings, no raw hex dumps. */
export function buildLlmInput(tx: ClassifyTx, ctx: ClassifyContext, txRef: string, guess: ClassResult | null) {
  const reg = ctx.registry.get(tx.chain, tx.toAddress);
  const ownLabels = [...new Set(tx.movements.map((m) => `${walletLabel(ctx, m.sourceId)} (${tx.chain.startsWith("exchange:") ? "exchange" : tx.chain})`))];
  return {
    txRef,
    chain: tx.chain.startsWith("exchange:") ? "exchange" : tx.chain,
    timestamp: tx.timestamp.toISOString().replace(".000Z", "Z"),
    method: tx.methodName ?? undefined,
    contractName: tx.contractName ?? undefined,
    registryLabel: reg?.label,
    legs: tx.movements.filter((m) => !isFiat(m.assetKey)).map((m) => ({
      direction: m.direction,
      symbol: m.symbol,
      amount: m.amount.toFixed(),
      valueUsd: m.valueUsd ? usd(m.valueUsd) : undefined,
      counterpartyLabel: counterpartyLabel(ctx, tx, m.counterparty),
    })),
    ownWalletLabels: ownLabels,
    rulesEngineGuess: guess && guess.category !== "unknown" ? { category: guess.category, confidence: guess.confidence } : undefined,
  };
}

async function callValidated(llm: LlmClassifier, items: Parameters<LlmClassifier["classify"]>[0], model: string): Promise<LlmItem[] | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await llm.classify(items, model);
      const parsed = LlmResultSchema.safeParse(raw);
      if (parsed.success) return parsed.data.results;
    } catch {
      // network or API error: retry once, then fall through to a question
    }
  }
  return null;
}

export interface LlmRunOptions {
  llm: LlmClassifier | null;
  cache: PatternCache;
  modelFast: string;
  modelSmart: string;
  maxPerCall: number;
  cachePrefix?: string;
  deadline: number;
}

/**
 * Classify transactions with the model.
 * 1. Pattern cache first (identical patterns cost one call).
 * 2. Batches of up to maxPerCall with the fast model; invalid output retried once.
 * 3. Confidence < 0.6 or "unknown" re-asked once with the smart model.
 * Returns results by tx id; items not reached before the deadline are left out.
 */
export async function classifyWithLlm(
  txs: { tx: ClassifyTx; guess: ClassResult | null }[],
  ctx: ClassifyContext,
  opts: LlmRunOptions,
): Promise<Map<string, ClassResult>> {
  const out = new Map<string, ClassResult>();
  const pending: { tx: ClassifyTx; guess: ClassResult | null; key: string }[] = [];
  for (const t of txs) {
    const key = patternKey(t.tx, ctx, opts.cachePrefix);
    const hit = await opts.cache.get(key);
    if (hit) {
      out.set(t.tx.id, fromCache(t.tx, hit.result, hit.model));
    } else {
      pending.push({ ...t, key });
    }
  }
  if (!opts.llm) {
    for (const p of pending) out.set(p.tx.id, failed(p.guess, "No AI key is configured, so this needs your answer."));
    return out;
  }

  // One representative per pattern.
  const reps = new Map<string, (typeof pending)[number]>();
  for (const p of pending) if (!reps.has(p.key)) reps.set(p.key, p);
  const repList = [...reps.values()];
  const resultsByKey = new Map<string, ClassResult>();

  for (let i = 0; i < repList.length; i += opts.maxPerCall) {
    if (Date.now() > opts.deadline) break;
    const chunk = repList.slice(i, i + opts.maxPerCall);
    const items = chunk.map((p, j) => ({ txRef: `t_${j}`, txHash: p.tx.txHash, payload: buildLlmInput(p.tx, ctx, `t_${j}`, p.guess) }));
    const fast = await callValidated(opts.llm, items, opts.modelFast);
    const byRef = new Map((fast ?? []).map((r) => [r.txRef, { ...r, model: opts.modelFast }]));

    const escalate = items.filter((it) => {
      const r = byRef.get(it.txRef);
      return r && (r.confidence < 0.6 || r.category === "unknown");
    });
    if (escalate.length && Date.now() < opts.deadline) {
      const smart = await callValidated(opts.llm, escalate, opts.modelSmart);
      for (const r of smart ?? []) byRef.set(r.txRef, { ...r, model: opts.modelSmart });
    }

    chunk.forEach((p, j) => {
      const r = byRef.get(`t_${j}`);
      if (!r) {
        resultsByKey.set(p.key, failed(p.guess, "The AI couldn't give a usable answer for this one, so it needs yours."));
        return;
      }
      const res: ClassResult = {
        category: r.category, confidence: r.confidence, rationale: r.rationale, source: "llm", ruleId: null, model: r.model,
        details: {}, questionForUser: r.confidence < CONFIDENCE_AUTO ? (r.questionForUser ?? "What was this transaction?") : undefined,
      };
      resultsByKey.set(p.key, res);
      if (r.confidence >= 0.6 && r.category !== "unknown") {
        void opts.cache.set(p.key, { category: r.category, confidence: r.confidence, rationaleTemplate: toTemplate(r.rationale, p.tx), questionForUser: r.questionForUser }, r.model);
      }
    });
  }

  for (const p of pending) {
    const r = resultsByKey.get(p.key);
    if (!r) continue;
    const rep = reps.get(p.key)!;
    out.set(p.tx.id, rep.tx.id === p.tx.id ? r : { ...r, rationale: fromTemplate(toTemplate(r.rationale, rep.tx), p.tx) });
  }
  return out;
}

function fromCache(tx: ClassifyTx, c: CachedResult, model: string): ClassResult {
  return {
    category: c.category, confidence: c.confidence, rationale: fromTemplate(c.rationaleTemplate, tx), source: "llm", ruleId: null, model,
    details: { patternCache: true }, questionForUser: c.confidence < CONFIDENCE_AUTO ? c.questionForUser : undefined,
  };
}

function failed(guess: ClassResult | null, why: string): ClassResult {
  return {
    category: guess?.category ?? "unknown", confidence: 0, rationale: guess ? `${guess.rationale} ${why}` : why, source: guess ? "rule" : "llm",
    ruleId: guess?.ruleId ?? null, model: guess ? null : "unavailable", details: {}, questionForUser: "What was this transaction?",
  };
}
