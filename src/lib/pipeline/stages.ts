import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import {
  classifications, llmCache, lots, movements, priceCache, questions, rawTransactions, sources, taxEvents, transactions, workspaces,
} from "@/db/schema";
import { env } from "@/config/env";
import { FIAT_USD, llamaCoinId as llmCoinIdSafe } from "@/config/assets";
import { D, cents, type Dec } from "@/lib/util/decimal";
import { hourBucket, toUnix, yearOf } from "@/lib/util/time";
import { log } from "@/lib/util/log";
import { getProviders, type Providers } from "@/lib/providers";
import type { BitcoinCursor, EvmCursor, RawRow, SolanaCursor } from "@/lib/providers/types";
import { normalizeEvm } from "@/lib/normalize/evm";
import { normalizeSolana } from "@/lib/normalize/solana";
import { normalizeBitcoin } from "@/lib/normalize/bitcoin";
import { normalizeCsv } from "@/lib/normalize/csv";
import type { NormTx } from "@/lib/normalize/types";
import type { GenericRow } from "@/lib/ingest/csv/types";
import { REGISTRY } from "@/lib/classify/registry";
import { buildPairs, classifyTransactions, findSpamAssets } from "@/lib/classify";
import type { ClassifyContext, ClassifyTx } from "@/lib/classify/types";
import { missingBasisQuestion, missingPriceQuestion, questionFor, type QuestionDraft } from "@/lib/classify/questions";
import type { CachedResult, PatternCache } from "@/lib/classify/llm";
import { runEngine } from "@/lib/tax/engine";
import { summarize } from "@/lib/tax/reports";
import {
  loadClassifyTxs, loadEngineInput, loadLatestClassifications, loadSources, openQuestionCount, settingsOf, type Workspace,
} from "@/lib/services/data";

export type StageResult = { done: boolean; message: string; doneCount?: number; total?: number };

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export function providersFor(ws: Workspace): Providers {
  return getProviders({ demo: ws.isDemo });
}

// --- fetching ------------------------------------------------------------------
export async function stageFetch(db: DB, ws: Workspace, deadline: number): Promise<StageResult> {
  const p = providersFor(ws);
  const srcs = await db.select().from(sources).where(eq(sources.workspaceId, ws.id));
  const pending = srcs.filter((s) => !s.fetchDone);
  for (const s of pending) {
    let cursor = s.fetchCursor as EvmCursor & SolanaCursor & BitcoinCursor;
    let done = false;
    while (!done && Date.now() < deadline) {
      let page: { rows: RawRow[]; cursor: EvmCursor & SolanaCursor & BitcoinCursor; done: boolean };
      if (s.kind === "evm_address") page = await p.evm(s.chain!).fetchPage(s.chain!, s.address!, cursor, deadline);
      else if (s.kind === "solana_address") page = await p.solana.fetchPage(s.address!, cursor, deadline);
      else if (s.kind === "bitcoin_address") page = await p.bitcoin.fetchPage(s.address!, cursor, deadline);
      else page = { rows: [], cursor, done: true };
      for (const c of chunk(page.rows, 300)) {
        await db.insert(rawTransactions).values(c.map((r) => ({
          workspaceId: ws.id, sourceId: s.id, chain: r.chain, txHash: r.txHash, timestamp: r.timestamp, payloadKind: r.payloadKind, payload: r.payload,
        }))).onConflictDoNothing();
      }
      log.info("fetched page", { source: s.id, rows: page.rows.length });
      cursor = page.cursor;
      done = page.done;
      await db.update(sources).set({ fetchCursor: cursor, fetchDone: done }).where(eq(sources.id, s.id));
    }
    if (!done) break;
  }
  const remaining = (await db.select({ id: sources.id }).from(sources).where(and(eq(sources.workspaceId, ws.id), eq(sources.fetchDone, false)))).length;
  return { done: remaining === 0, message: `Fetching history: ${srcs.length - remaining} of ${srcs.length} sources done`, doneCount: srcs.length - remaining, total: srcs.length };
}

// --- normalizing ---------------------------------------------------------------
export async function stageNormalize(db: DB, ws: Workspace): Promise<StageResult> {
  const { rows: srcs, own } = await loadSources(db, ws.id);
  const raws = await db.select().from(rawTransactions).where(eq(rawTransactions.workspaceId, ws.id));
  const byKind = { evm: [] as RawRow[], sol: [] as RawRow[], btc: [] as RawRow[] };
  const csvBySource = new Map<string, GenericRow[]>();
  const kindOf = new Map(srcs.map((s) => [s.id, s.kind]));
  for (const r of raws) {
    const k = kindOf.get(r.sourceId);
    const row: RawRow = { chain: r.chain, txHash: r.txHash, timestamp: r.timestamp, payloadKind: r.payloadKind, payload: r.payload as Record<string, unknown> };
    if (k === "evm_address") byKind.evm.push(row);
    else if (k === "solana_address") byKind.sol.push(row);
    else if (k === "bitcoin_address") byKind.btc.push(row);
    else {
      if (!csvBySource.has(r.sourceId)) csvBySource.set(r.sourceId, []);
      csvBySource.get(r.sourceId)!.push(r.payload as unknown as GenericRow);
    }
  }
  const norm: NormTx[] = [...normalizeEvm(byKind.evm, own), ...normalizeSolana(byKind.sol, own), ...normalizeBitcoin(byKind.btc, own)];
  for (const [sid, rows] of csvBySource) norm.push(...normalizeCsv(rows.sort((a, b) => a.index - b.index), sid));

  // Contract names and method names (cached forever per chain/address).
  const p = providersFor(ws);
  for (const t of norm) {
    if (!t.methodName && t.methodSig) t.methodName = await p.contractInfo.methodName(t.methodSig);
  }

  // Keep transaction ids stable across re-normalization so classifications and answers survive.
  const keptIds: string[] = [];
  await db.delete(movements).where(eq(movements.workspaceId, ws.id));
  for (const c of chunk(norm, 200)) {
    const inserted = await db.insert(transactions).values(c.map((t) => ({
      workspaceId: ws.id, chain: t.chain, txHash: t.txHash, timestamp: t.timestamp, fromAddress: t.fromAddress, toAddress: t.toAddress,
      methodSig: t.methodSig, methodName: t.methodName, feeAsset: t.feeAsset, feeSymbol: t.feeSymbol, feeAmount: t.feeAmount,
      feeValueUsd: t.feeValueUsd, feePaidBySourceId: t.feePaidBySourceId, meta: t.meta,
    }))).onConflictDoUpdate({
      target: [transactions.workspaceId, transactions.chain, transactions.txHash],
      set: {
        timestamp: sql`excluded.timestamp`, fromAddress: sql`excluded.from_address`, toAddress: sql`excluded.to_address`,
        methodSig: sql`excluded.method_sig`, methodName: sql`excluded.method_name`, feeAsset: sql`excluded.fee_asset`, feeSymbol: sql`excluded.fee_symbol`,
        feeAmount: sql`excluded.fee_amount`, feeValueUsd: sql`excluded.fee_value_usd`, feePaidBySourceId: sql`excluded.fee_paid_by_source_id`, meta: sql`excluded.meta`,
      },
    }).returning({ id: transactions.id, chain: transactions.chain, txHash: transactions.txHash });
    const idOf = new Map(inserted.map((r) => [`${r.chain}|${r.txHash}`, r.id]));
    const movRows = c.flatMap((t) => t.movements.map((m) => {
      const preset = m.presetValueUsd ? new D(m.presetValueUsd) : null;
      const isUsd = m.assetKey === FIAT_USD;
      return {
        transactionId: idOf.get(`${t.chain}|${t.txHash}`)!, workspaceId: ws.id, sourceId: m.sourceId, seq: m.seq, direction: m.direction,
        assetKey: m.assetKey, symbol: m.symbol, decimals: m.decimals, amount: m.amount, counterparty: m.counterparty,
        priceUsd: isUsd ? "1" : preset ? preset.div(m.amount).toFixed() : null,
        valueUsd: isUsd ? m.amount : preset ? preset.toFixed() : null,
        priceSource: isUsd ? "fiat" : preset ? "csv" : null,
      };
    }));
    for (const mc of chunk(movRows, 500)) if (mc.length) await db.insert(movements).values(mc);
    keptIds.push(...inserted.map((r) => r.id));
  }
  if (keptIds.length) await db.delete(transactions).where(and(eq(transactions.workspaceId, ws.id), notInArray(transactions.id, keptIds)));
  else await db.delete(transactions).where(eq(transactions.workspaceId, ws.id));
  const legs = norm.reduce((a, t) => a + t.movements.length, 0);
  return { done: true, message: `Grouped into ${norm.length} transactions with ${legs} legs`, doneCount: norm.length, total: norm.length };
}

// --- pricing -------------------------------------------------------------------
export async function stagePrice(db: DB, ws: Workspace, deadline: number): Promise<StageResult> {
  const p = providersFor(ws);
  const prefix = p.mock ? "demo|" : "";
  const movs = await db.select().from(movements).where(and(eq(movements.workspaceId, ws.id), isNull(movements.priceSource)));
  const txs = await db.select().from(transactions).where(and(eq(transactions.workspaceId, ws.id), isNull(transactions.feeValueUsd)));
  const feeTxs = txs.filter((t) => t.feeAmount && t.feeAsset);
  const txTime = new Map((await db.select({ id: transactions.id, ts: transactions.timestamp }).from(transactions).where(eq(transactions.workspaceId, ws.id))).map((r) => [r.id, r.ts]));

  type Need = { assetKey: string; bucket: Date };
  const needs = new Map<string, Need>();
  const keyOf = (a: string, b: Date) => `${a}@${b.toISOString()}`;
  for (const m of movs) {
    const b = hourBucket(txTime.get(m.transactionId)!);
    needs.set(keyOf(m.assetKey, b), { assetKey: m.assetKey, bucket: b });
  }
  for (const t of feeTxs) needs.set(keyOf(t.feeAsset!, hourBucket(t.timestamp)), { assetKey: t.feeAsset!, bucket: hourBucket(t.timestamp) });

  // Cache lookup
  const prices = new Map<string, string | null>();
  const needList = [...needs.values()];
  for (const c of chunk(needList, 200)) {
    const cached = await db.select().from(priceCache).where(inArray(priceCache.assetKey, [...new Set(c.map((n) => prefix + n.assetKey))]));
    for (const row of cached) prices.set(keyOf(row.assetKey.slice(prefix.length), row.hourBucket), row.priceUsd);
  }
  const toFetch = needList.filter((n) => !prices.has(keyOf(n.assetKey, n.bucket)));
  const queries = toFetch.map((n) => ({ n, coinId: llmCoinIdSafe(n.assetKey) })).filter((q) => q.coinId);
  let fetchedAll = true;
  if (queries.length) {
    let res: Record<string, string> = {};
    try {
      res = await p.prices.getPrices(queries.map((q) => ({ coinId: q.coinId!, timestamp: toUnix(q.n.bucket) })), deadline);
    } catch (e) {
      log.warn("price fetch failed", { error: String(e) });
      fetchedAll = false;
    }
    if (Date.now() > deadline) fetchedAll = false;
    const rows = queries.map((q) => {
      const price = res[`${q.coinId}@${toUnix(q.n.bucket)}`] ?? null;
      prices.set(keyOf(q.n.assetKey, q.n.bucket), price);
      return { assetKey: prefix + q.n.assetKey, hourBucket: q.n.bucket, priceUsd: price, source: p.mock ? "fixture" : "defillama" };
    });
    if (fetchedAll) for (const c of chunk(rows, 300)) await db.insert(priceCache).values(c).onConflictDoNothing();
  }
  for (const n of toFetch) if (!llmCoinIdSafe(n.assetKey)) prices.set(keyOf(n.assetKey, n.bucket), null);
  if (!fetchedAll) return { done: false, message: "Looking up prices", doneCount: needList.length - toFetch.length, total: needList.length };

  // User-entered prices from answered missing_price questions win over everything.
  const priceAnswers = await db.select().from(questions).where(and(eq(questions.workspaceId, ws.id), eq(questions.kind, "missing_price")));
  const userValue = new Map<string, string>();
  for (const q of priceAnswers) {
    const a = q.answer as { value?: string; input?: { usd?: string } } | null;
    const d = q.details as { assetKey?: string };
    if (!a || !q.transactionId || !d.assetKey) continue;
    userValue.set(`${q.transactionId}|${d.assetKey}`, a.value === "worthless" ? "0" : (a.input?.usd ?? "0"));
  }

  for (const m of movs) {
    const uv = userValue.get(`${m.transactionId}|${m.assetKey}`);
    if (uv !== undefined) {
      await db.update(movements).set({ valueUsd: uv, priceUsd: new D(uv).div(m.amount).toFixed(), priceSource: "user" }).where(eq(movements.id, m.id));
      continue;
    }
    const price = prices.get(keyOf(m.assetKey, hourBucket(txTime.get(m.transactionId)!)));
    if (price) {
      await db.update(movements).set({ priceUsd: price, valueUsd: new D(m.amount).mul(price).toFixed(), priceSource: p.mock ? "fixture" : "defillama" }).where(eq(movements.id, m.id));
    } else {
      await db.update(movements).set({ priceSource: "missing" }).where(eq(movements.id, m.id));
    }
  }
  for (const t of feeTxs) {
    const price = t.feeAsset === FIAT_USD ? "1" : prices.get(keyOf(t.feeAsset!, hourBucket(t.timestamp)));
    await db.update(transactions).set({ feeValueUsd: price ? new D(t.feeAmount!).mul(price).toFixed() : "0" }).where(eq(transactions.id, t.id));
  }
  const missing = movs.filter((m) => !prices.get(keyOf(m.assetKey, hourBucket(txTime.get(m.transactionId)!))) && !userValue.has(`${m.transactionId}|${m.assetKey}`)).length;
  return { done: true, message: `Priced ${movs.length - missing} legs${missing ? `, ${missing} without a market price` : ""}`, doneCount: movs.length, total: movs.length };
}

// --- classifying ---------------------------------------------------------------
function dbPatternCache(db: DB): PatternCache {
  return {
    async get(key) {
      const r = await db.select().from(llmCache).where(eq(llmCache.patternKey, key));
      return r[0] ? { result: r[0].result as CachedResult, model: r[0].model } : null;
    },
    async set(key, result, model) {
      await db.insert(llmCache).values({ patternKey: key, result, model }).onConflictDoNothing();
    },
  };
}

export async function buildContext(db: DB, ws: Workspace, txs: ClassifyTx[]): Promise<ClassifyContext> {
  const { own, labels } = await loadSources(db, ws.id);
  const base: ClassifyContext = { own, sourceLabels: labels, registry: REGISTRY, settings: settingsOf(ws), pairs: new Map(), spamAssets: new Set() };
  base.pairs = buildPairs(txs, base);
  base.spamAssets = findSpamAssets(txs, base);
  return base;
}

async function insertQuestions(db: DB, wsId: string, drafts: QuestionDraft[]) {
  if (!drafts.length) return;
  await db.insert(questions).values(drafts.map((d) => ({
    workspaceId: wsId, transactionId: d.transactionId, kind: d.kind, prompt: d.prompt, options: d.options, details: d.details, priority: d.priority,
  })));
}

export async function stageClassify(db: DB, ws: Workspace, deadline: number): Promise<StageResult> {
  const p = providersFor(ws);
  const txs = await loadClassifyTxs(db, ws.id);
  const ctx = await buildContext(db, ws, txs);
  const latest = await loadLatestClassifications(db, ws.id);
  const toClassify = txs.filter((t) => {
    const c = latest.get(t.id);
    return !c || c.source === "rule"; // user answers stay; AI answers stay (re-asked only when the tx itself changes)
  });
  const outcomes = await classifyTransactions(toClassify, ctx, {
    llm: p.llm, cache: dbPatternCache(db), modelFast: env.modelFast, modelSmart: env.modelSmart, maxPerCall: env.llmMaxTxPerCall,
    cachePrefix: p.mock ? "demo|" : "", deadline,
  });

  const existingQs = await db.select().from(questions).where(eq(questions.workspaceId, ws.id));
  const qKey = (txId: string | null, kind: string) => `${txId}|${kind}`;
  const haveQ = new Set(existingQs.map((q) => qKey(q.transactionId, q.kind)));
  const drafts: QuestionDraft[] = [];
  const stillNeeded = new Set<string>();

  for (const tx of toClassify) {
    const o = outcomes.get(tx.id);
    if (!o) continue;
    const prev = latest.get(tx.id);
    const r = o.result;
    const changed = !prev || prev.category !== r.category || prev.rationale !== r.rationale || Number(prev.confidence) !== r.confidence || prev.source !== r.source;
    const q = questionFor(tx, r, o.guess, ctx);
    if (changed) {
      await db.insert(classifications).values({
        transactionId: tx.id, version: (prev?.version ?? 0) + 1, category: r.category, source: r.source, ruleId: r.ruleId, model: r.model,
        confidence: new D(r.confidence).toFixed(4), rationale: r.rationale, details: r.details, provisional: Boolean(q),
      });
    }
    if (q) {
      stillNeeded.add(qKey(q.transactionId, q.kind));
      if (!haveQ.has(qKey(q.transactionId, q.kind))) {
        drafts.push(q);
        haveQ.add(qKey(q.transactionId, q.kind));
      }
    }
  }

  // Missing prices on non-spam transactions become questions.
  const finalCls = await loadLatestClassifications(db, ws.id);
  for (const tx of txs) {
    const c = finalCls.get(tx.id);
    if (!c || c.category === "spam") continue;
    const m = tx.movements.find((mv) => mv.priceSource === "missing");
    if (!m) continue;
    stillNeeded.add(qKey(tx.id, "missing_price"));
    if (!haveQ.has(qKey(tx.id, "missing_price"))) {
      drafts.push(missingPriceQuestion(tx, m.assetKey, m.symbol, m.amount));
      haveQ.add(qKey(tx.id, "missing_price"));
    }
  }

  // Open questions that no longer apply are removed (e.g. a newly added wallet explained a transfer).
  const classifiedIds = new Set(toClassify.map((t) => t.id));
  const stale = existingQs.filter((q) => !q.answer && q.kind !== "missing_basis" && q.transactionId && classifiedIds.has(q.transactionId) && !stillNeeded.has(qKey(q.transactionId, q.kind)));
  if (stale.length) await db.delete(questions).where(inArray(questions.id, stale.map((q) => q.id)));
  await insertQuestions(db, ws.id, drafts);

  const reached = toClassify.filter((t) => outcomes.has(t.id)).length;
  if (reached < toClassify.length) {
    return { done: false, message: `Classifying ${reached} of ${toClassify.length}`, doneCount: reached, total: toClassify.length };
  }

  // A provisional engine run finds missing cost basis now, so every question is asked in one round.
  await createMissingBasisQuestions(db, { ...ws });
  return { done: true, message: `Classified ${txs.length} transactions`, doneCount: txs.length, total: txs.length };
}

async function createMissingBasisQuestions(db: DB, ws: Workspace): Promise<number> {
  const input = await loadEngineInput(db, ws);
  const result = runEngine({ transactions: input.txs.filter((t) => t.category !== "unknown"), settings: settingsOf(ws), manualLots: input.manualLots });
  const { labels } = await loadSources(db, ws.id);
  const existing = await db.select().from(questions).where(and(eq(questions.workspaceId, ws.id), eq(questions.kind, "missing_basis")));
  const have = new Set(existing.map((q) => `${q.transactionId}|${(q.details as { assetKey?: string }).assetKey}`));
  const drafts = result.missingBasis
    .filter((mb) => !have.has(`${mb.transactionId}|${mb.assetKey}`))
    .map((mb) => missingBasisQuestion(mb, labels[mb.sourceId] ?? "your wallet"));
  await insertQuestions(db, ws.id, drafts);
  return drafts.length;
}

// --- computing -----------------------------------------------------------------
export async function stageCompute(db: DB, ws: Workspace): Promise<StageResult & { newQuestions: number }> {
  const newQuestions = await createMissingBasisQuestions(db, ws);
  if (newQuestions > 0) return { done: false, newQuestions, message: `${newQuestions} new question${newQuestions > 1 ? "s" : ""}` };

  const settings = settingsOf(ws);
  const input = await loadEngineInput(db, ws);
  const result = runEngine({ transactions: input.txs, settings, manualLots: input.manualLots });
  const version = ws.reportVersion + 1;
  const txIds = new Set(input.txs.map((t) => t.id));
  const uuidOrNull = (id: string | null) => (id && txIds.has(id) ? id : null);

  await db.delete(lots).where(eq(lots.workspaceId, ws.id));
  for (const c of chunk(result.lots, 400)) {
    await db.insert(lots).values(c.map((l) => ({
      workspaceId: ws.id, engineId: l.id, sourceId: l.sourceId, assetKey: l.assetKey, acquiredAt: l.acquiredAt, amount: l.amount.toFixed(),
      remaining: l.remaining.toFixed(), costBasisUsd: l.costBasisUsd.toFixed(), origin: l.origin, originTransactionId: uuidOrNull(l.originTransactionId), parentLotId: l.parentLotId,
    })));
  }
  for (const c of chunk(result.events, 400)) {
    await db.insert(taxEvents).values(c.map((e) => e.kind === "disposal"
      ? {
          workspaceId: ws.id, transactionId: e.transactionId, reportVersion: version, kind: "disposal" as const, sourceId: e.sourceId, assetKey: e.assetKey, symbol: e.symbol,
          amount: e.amount.toFixed(), acquiredAt: e.acquiredAt, disposedAt: e.disposedAt, proceedsUsd: e.proceedsUsd.toFixed(), costBasisUsd: e.costBasisUsd.toFixed(),
          gainUsd: e.gainUsd.toFixed(), term: e.term, lotId: e.lotId, basisUnknown: e.basisUnknown, isFee: e.isFee,
        }
      : {
          workspaceId: ws.id, transactionId: e.transactionId, reportVersion: version, kind: "income" as const, sourceId: e.sourceId, assetKey: e.assetKey, symbol: e.symbol,
          amount: e.amount.toFixed(), receivedAt: e.receivedAt, valueUsd: e.valueUsd.toFixed(), incomeType: e.incomeType,
        }));
  }
  // Keep only the latest and the approved versions.
  const keep = [version, ...(ws.approvedReportVersion ? [ws.approvedReportVersion] : [])];
  await db.delete(taxEvents).where(and(eq(taxEvents.workspaceId, ws.id), notInArray(taxEvents.reportVersion, keep)));

  const inYear = result.events.filter((e) => yearOf(e.kind === "disposal" ? e.disposedAt : e.receivedAt, settings.timezone) === settings.taxYear);
  const summary = summarize(inYear, settings.taxYear);
  await db.update(workspaces).set({
    reportVersion: version,
    report: {
      version, computedAt: new Date().toISOString(), summary,
      warnings: result.warnings.map((w) => ({ ...w })), txEffects: result.txEffects,
      unknownBasisProceeds: cents(inYear.filter((e) => e.kind === "disposal" && e.basisUnknown).reduce((a, e) => a.plus((e as { proceedsUsd: Dec }).proceedsUsd), new D(0))).toFixed(2),
    },
  }).where(eq(workspaces.id, ws.id));
  return { done: true, newQuestions: 0, message: `Computed ${inYear.length} tax events for ${settings.taxYear}` };
}

export { openQuestionCount };
