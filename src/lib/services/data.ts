/** Loaders that turn DB rows into the shapes the pure modules use. */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db/client";
import { classifications, movements, questions, sources, transactions, workspaces } from "@/db/schema";
import { D, decOrNull } from "@/lib/util/decimal";
import { checkManualBasis } from "@/lib/tax/manualBasis";
import { ownKey, type OwnMap, type TxMeta } from "@/lib/normalize/types";
import type { ClassifyTx } from "@/lib/classify/types";
import { defaultSettings, type Category, type EngineTx, type ManualLot, type Settings, type TxDetails } from "@/lib/tax/types";

export type Workspace = typeof workspaces.$inferSelect;
export type Source = typeof sources.$inferSelect;
export type Classification = typeof classifications.$inferSelect;

export function settingsOf(ws: Workspace): Settings {
  return { ...defaultSettings(ws.taxYear), ...(ws.settings as Partial<Settings>), taxYear: ws.taxYear };
}

export async function loadSources(db: DB, workspaceId: string) {
  const rows = await db.select().from(sources).where(eq(sources.workspaceId, workspaceId));
  const own: OwnMap = new Map();
  const labels: Record<string, string> = {};
  for (const s of rows) {
    labels[s.id] = s.chain && s.kind === "evm_address" ? `${s.label} (${s.chain})` : s.label;
    if (s.address && s.chain) own.set(ownKey(s.chain, s.address), s.id);
  }
  return { rows, own, labels };
}

export async function loadClassifyTxs(db: DB, workspaceId: string): Promise<ClassifyTx[]> {
  const txs = await db.select().from(transactions).where(eq(transactions.workspaceId, workspaceId));
  const movs = await db.select().from(movements).where(eq(movements.workspaceId, workspaceId));
  const byTx = new Map<string, (typeof movs)[number][]>();
  for (const m of movs) {
    if (!byTx.has(m.transactionId)) byTx.set(m.transactionId, []);
    byTx.get(m.transactionId)!.push(m);
  }
  return txs
    .map((t) => ({
      id: t.id, chain: t.chain, txHash: t.txHash, timestamp: t.timestamp, fromAddress: t.fromAddress, toAddress: t.toAddress,
      methodName: t.methodName, methodSig: t.methodSig, contractName: t.contractName, feeAmount: decOrNull(t.feeAmount),
      feePaidBySourceId: t.feePaidBySourceId, meta: (t.meta ?? {}) as TxMeta,
      movements: (byTx.get(t.id) ?? []).sort((a, b) => a.seq - b.seq).map((m) => ({
        id: m.id, sourceId: m.sourceId, direction: m.direction, assetKey: m.assetKey, symbol: m.symbol, amount: new D(m.amount),
        valueUsd: decOrNull(m.valueUsd), priceSource: m.priceSource, counterparty: m.counterparty,
      })),
    }))
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime() || (a.txHash < b.txHash ? -1 : 1));
}

/** Latest classification per transaction. */
export async function loadLatestClassifications(db: DB, workspaceId: string): Promise<Map<string, Classification>> {
  const rows = await db
    .select({ c: classifications })
    .from(classifications)
    .innerJoin(transactions, eq(transactions.id, classifications.transactionId))
    .where(eq(transactions.workspaceId, workspaceId))
    .orderBy(desc(classifications.version));
  const out = new Map<string, Classification>();
  for (const { c } of rows) if (!out.has(c.transactionId)) out.set(c.transactionId, c);
  return out;
}

export async function loadEngineInput(db: DB, ws: Workspace): Promise<{ txs: EngineTx[]; manualLots: ManualLot[]; classifyTxs: ClassifyTx[] }> {
  const ctxs = await loadClassifyTxs(db, ws.id);
  const cls = await loadLatestClassifications(db, ws.id);
  const raw = await db.select().from(transactions).where(eq(transactions.workspaceId, ws.id));
  const rawById = new Map(raw.map((r) => [r.id, r]));
  const txs: EngineTx[] = ctxs.map((t) => {
    const c = cls.get(t.id);
    const r = rawById.get(t.id)!;
    return {
      id: t.id, txHash: t.txHash, chain: t.chain, timestamp: t.timestamp, category: (c?.category ?? "unknown") as Category,
      movements: t.movements.map((m) => ({ id: m.id, sourceId: m.sourceId, direction: m.direction, assetKey: m.assetKey, symbol: m.symbol, amount: m.amount, valueUsd: m.valueUsd })),
      fees: r.feeAmount && r.feePaidBySourceId && r.feeAsset
        ? [{ sourceId: r.feePaidBySourceId, assetKey: r.feeAsset, symbol: r.feeSymbol ?? "", amount: new D(r.feeAmount), valueUsd: decOrNull(r.feeValueUsd) }]
        : [],
      details: (c?.details ?? {}) as TxDetails,
    };
  });
  const answered = await db.select().from(questions).where(and(eq(questions.workspaceId, ws.id), eq(questions.kind, "missing_basis")));
  const manualLots: ManualLot[] = [];
  const saleAt = new Map(raw.map((r) => [r.id, r.timestamp]));
  for (const q of answered) {
    const a = q.answer as { value?: string; input?: { date?: string; usd?: string } } | null;
    const d = q.details as { sourceId?: string; assetKey?: string; shortfall?: string };
    if (a?.value === "bought_exchange" && a.input && d.sourceId && d.assetKey && d.shortfall && q.transactionId) {
      const sale = saleAt.get(q.transactionId);
      const check = sale ? checkManualBasis(a.input, sale, settingsOf(ws).timezone) : null;
      if (check?.ok) manualLots.push({ id: q.id, sourceId: d.sourceId, assetKey: d.assetKey, amount: new D(d.shortfall), acquiredAt: check.acquiredAt, costBasisUsd: new D(a.input.usd!) });
    }
  }
  return { txs, manualLots, classifyTxs: ctxs };
}

export async function openQuestionCount(db: DB, workspaceId: string): Promise<number> {
  const rows = await db.select({ id: questions.id, answer: questions.answer }).from(questions).where(eq(questions.workspaceId, workspaceId));
  return rows.filter((r) => r.answer === null).length;
}

export async function txIdsOf(db: DB, workspaceId: string): Promise<string[]> {
  return (await db.select({ id: transactions.id }).from(transactions).where(eq(transactions.workspaceId, workspaceId))).map((r) => r.id);
}

export { inArray };
