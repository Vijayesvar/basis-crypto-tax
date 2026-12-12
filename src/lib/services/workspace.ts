import { formatInTimeZone } from "date-fns-tz";
import fs from "node:fs";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import { auditLog, classifications, questions, rawTransactions, sources, taxEvents, transactions, workspaces } from "@/db/schema";
import { EVM_CHAINS, explorerUrl, chainLabel } from "@/config/app";
import { isFiat } from "@/config/assets";
import { D, decOrNull, fmtAmount } from "@/lib/util/decimal";
import { activeTaxYear, calendarDate, prettyDate, reportDate, yearOf } from "@/lib/util/time";
import { hashToken, newToken } from "@/lib/security/workspaceAuth";
import { detectAddressKind, looksLikeSecret, SECRET_MESSAGE, csvContainsSecret } from "@/lib/security/secretDetector";
import { isExtendedPublicKey, normalizeBitcoinAddress } from "@/lib/security/bitcoin";
import { CSV_FORMATS, FORMAT_INFO, parseExchangeCsv, type CsvFormat } from "@/lib/ingest/csv";
import { CsvFormatError } from "@/lib/ingest/csv/types";
import Papa from "papaparse";
import { CATEGORIES, CATEGORY_LABELS, defaultSettings, type Category, type DisposalEvent, type IncomeEvent, type Settings, type TaxEvent } from "@/lib/tax/types";
import { checkManualBasis } from "@/lib/tax/manualBasis";
import { auditCsv, form8949Csv, incomeCsv, summarize, type AuditRow } from "@/lib/tax/reports";
import type { QOption } from "@/lib/classify/questions";
import { setStatus } from "@/lib/pipeline/advance";
import { loadClassifyTxs, loadLatestClassifications, loadSources, openQuestionCount, settingsOf, type Workspace } from "./data";
import { legsSummary } from "@/lib/classify/describe";

export class UserError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const DEMO = {
  metamask: "0xa11ce0000000000000000000000000000000000a",
  ledger: "0x1ed9e20000000000000000000000000000000002",
  phantom: "PhantomDemoWa11et1111111111111111111111111",
  coldBtc: "bc1qvfshx6tnv3jk6mmrdakxgum5daexzem9cv7eq6",
};

// --- create / delete -------------------------------------------------------------
export async function createWorkspace(db: DB, opts: { demo: boolean }): Promise<{ id: string; token: string }> {
  const token = newToken();
  const taxYear = activeTaxYear();
  const [ws] = await db.insert(workspaces).values({
    secretHash: hashToken(token), taxYear, isDemo: opts.demo, settings: defaultSettings(taxYear),
  }).returning();
  await db.insert(auditLog).values({ workspaceId: ws!.id, actor: "system", action: "workspace_created", data: { demo: opts.demo } });
  if (opts.demo) {
    await db.update(workspaces).set({ taxYear: 2025, settings: defaultSettings(2025) }).where(eq(workspaces.id, ws!.id));
    await addAddressSources(db, ws!.id, { address: DEMO.metamask, label: "MetaMask", chains: ["ethereum", "base"] });
    await addAddressSources(db, ws!.id, { address: DEMO.ledger, label: "Ledger", chains: ["ethereum"] });
    await addAddressSources(db, ws!.id, { address: DEMO.phantom, label: "Phantom" });
    await addAddressSources(db, ws!.id, { address: DEMO.coldBtc, label: "Cold storage" });
    const csv = fs.readFileSync(path.resolve(process.cwd(), "fixtures/csv/coinbase_demo.csv"), "utf8");
    const cb = await uploadCsv(db, ws!.id, { format: "coinbase", label: "Coinbase", text: csv });
    const form = fs.readFileSync(path.resolve(process.cwd(), "fixtures/csv/coinbase_1099da_demo.csv"), "utf8");
    const { uploadBrokerForm } = await import("./broker");
    await uploadBrokerForm(db, ws!, { broker: "Coinbase", sourceId: cb.sourceId, text: form });
    await startRun(db, ws!.id);
  }
  return { id: ws!.id, token };
}

export async function deleteWorkspace(db: DB, id: string) {
  // Cascades remove sources, raw rows, transactions, movements, classifications, questions, lots, events and audit rows.
  await db.delete(workspaces).where(eq(workspaces.id, id));
}

// --- sources ---------------------------------------------------------------------
export const AddSourceSchema = z.object({
  address: z.string().trim().min(1).max(200),
  label: z.string().trim().max(60).optional(),
  chains: z.array(z.enum(EVM_CHAINS)).optional(),
});

export async function addAddressSources(db: DB, workspaceId: string, input: z.infer<typeof AddSourceSchema>) {
  if (looksLikeSecret(input.address, "address") || (input.label && looksLikeSecret(input.label, "free_text"))) throw new UserError(SECRET_MESSAGE);
  if (isExtendedPublicKey(input.address)) throw new UserError("That's an extended public key (xpub). For now, add the Bitcoin addresses themselves (bc1..., 1... or 3...). Support for xpubs is coming.");
  const kind = detectAddressKind(input.address);
  if (!kind) throw new UserError("That doesn't look like a wallet address. We read Ethereum-style addresses (0x...), Bitcoin addresses (bc1..., 1..., 3...) and Solana addresses.");
  const existing = await db.select().from(sources).where(eq(sources.workspaceId, workspaceId));
  const label = input.label?.trim() || (kind === "evm" ? `Wallet ${input.address.slice(0, 6)}` : kind === "bitcoin" ? `Bitcoin ${input.address.slice(0, 6)}` : `Solana ${input.address.slice(0, 4)}`);
  const rows: (typeof sources.$inferInsert)[] = [];
  if (kind === "evm") {
    const address = input.address.toLowerCase();
    for (const chain of input.chains?.length ? input.chains : EVM_CHAINS) {
      if (existing.some((s) => s.chain === chain && s.address === address)) continue;
      rows.push({ workspaceId, kind: "evm_address", chain, address, label });
    }
  } else if (kind === "bitcoin") {
    const address = normalizeBitcoinAddress(input.address);
    if (!existing.some((s) => s.chain === "bitcoin" && s.address === address)) rows.push({ workspaceId, kind: "bitcoin_address", chain: "bitcoin", address, label });
  } else if (!existing.some((s) => s.chain === "solana" && s.address === input.address)) {
    rows.push({ workspaceId, kind: "solana_address", chain: "solana", address: input.address, label });
  }
  if (rows.length) await db.insert(sources).values(rows);
  await db.insert(auditLog).values({ workspaceId, actor: "user", action: "source_added", data: { kind, chains: rows.map((r) => r.chain), label } });
  return rows.length;
}

export const UploadFormatSchema = z.enum([...CSV_FORMATS, "auto"]);

export async function uploadCsv(db: DB, workspaceId: string, input: { format: CsvFormat | "auto"; label: string; text: string }) {
  // Check for secrets before parsing, so a pasted key never reaches an error message.
  const flat = Papa.parse<Record<string, string>>(input.text, { header: true, skipEmptyLines: true }).data;
  if (csvContainsSecret(flat)) throw new UserError(SECRET_MESSAGE);
  let parsed;
  try {
    parsed = parseExchangeCsv(input.text, input.format);
  } catch (e) {
    if (e instanceof CsvFormatError) throw new UserError(e.message);
    throw e;
  }
  const { rows, skipped, format } = parsed;
  if (!rows.length) {
    const why = Object.keys(skipped).length ? ` Rows we skipped: ${describeSkipped(skipped)}.` : "";
    throw new UserError(`No crypto buys, sells, trades, transfers or rewards found in that file.${why}`);
  }
  const label = input.label || FORMAT_INFO[format].label;
  const [src] = await db.insert(sources).values({ workspaceId, kind: "csv_exchange", format, label, fetchDone: true }).returning();
  for (let i = 0; i < rows.length; i += 300) {
    await db.insert(rawTransactions).values(rows.slice(i, i + 300).map((r) => ({
      workspaceId, sourceId: src!.id, chain: `exchange:${src!.id}`, txHash: `csvrow:${r.index}`, timestamp: new Date(r.timestamp), payloadKind: "csv_row", payload: r as unknown as Record<string, unknown>,
    })));
  }
  await db.insert(auditLog).values({ workspaceId, actor: "user", action: "csv_uploaded", data: { format, rows: rows.length, skipped } });
  return { sourceId: src!.id, rows: rows.length, format, formatLabel: FORMAT_INFO[format].label, skipped, skippedSummary: describeSkipped(skipped) };
}

export function describeSkipped(skipped: Record<string, number>): string {
  return Object.entries(skipped).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(", ");
}

export async function removeSource(db: DB, workspaceId: string, sourceId: string) {
  await db.delete(sources).where(and(eq(sources.id, sourceId), eq(sources.workspaceId, workspaceId)));
  await db.insert(auditLog).values({ workspaceId, actor: "user", action: "source_removed", data: { sourceId } });
  const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  if (ws && ws.status !== "created") await setStatus(db, workspaceId, "fetching", "", { approvedAt: null, approvedReportVersion: null });
}

export async function startRun(db: DB, workspaceId: string) {
  const srcs = await db.select().from(sources).where(eq(sources.workspaceId, workspaceId));
  if (!srcs.length) throw new UserError("Add at least one wallet or CSV first.");
  await setStatus(db, workspaceId, "fetching", "Starting");
  await db.insert(auditLog).values({ workspaceId, actor: "user", action: "run_started", data: {} });
}

// --- client link (for accountants) --------------------------------------------------
export const ClientLinkSchema = z.object({ clientName: z.string().trim().max(60).optional() });

/** Creates (or replaces) the question-only link. The token is returned once and only its hash is stored. */
export async function createClientLink(db: DB, ws: Workspace, input: z.infer<typeof ClientLinkSchema>) {
  if (input.clientName && looksLikeSecret(input.clientName, "free_text")) throw new UserError(SECRET_MESSAGE);
  const token = newToken();
  await db.update(workspaces).set({ clientSecretHash: hashToken(token), clientName: input.clientName || null }).where(eq(workspaces.id, ws.id));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "client_link_created", data: { replaced: Boolean(ws.clientSecretHash) } });
  return { token };
}

export async function revokeClientLink(db: DB, ws: Workspace) {
  await db.update(workspaces).set({ clientSecretHash: null }).where(eq(workspaces.id, ws.id));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "client_link_revoked", data: {} });
}

/** What the client sees: questions only, plus enough context to know who asked. */
export async function clientView(db: DB, ws: Workspace) {
  const qs = await listQuestions(db, ws);
  return { taxYear: ws.taxYear, clientName: ws.clientName, status: ws.status, questions: qs.map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, answer: q.answer, tx: q.tx })) };
}

// --- status / counts -------------------------------------------------------------
export async function workspaceStatus(db: DB, ws: Workspace) {
  const srcs = await db.select().from(sources).where(eq(sources.workspaceId, ws.id));
  const txs = await db.select({ id: transactions.id }).from(transactions).where(eq(transactions.workspaceId, ws.id));
  const cls = await loadLatestClassifications(db, ws.id);
  const auto = [...cls.values()].filter((c) => c.source !== "user" && !c.provisional).length;
  return {
    id: ws.id, status: ws.status, taxYear: ws.taxYear, isDemo: ws.isDemo, progress: ws.progress, lastError: ws.lastError,
    approvedAt: ws.approvedAt, reportVersion: ws.reportVersion, clientLink: { active: Boolean(ws.clientSecretHash), clientName: ws.clientName },
    sources: srcs.map((s) => ({ id: s.id, kind: s.kind, format: s.format, chain: s.chain, address: s.address, label: s.label, fetchDone: s.fetchDone })),
    counts: { transactions: txs.length, autoClassified: auto, questionsWaiting: await openQuestionCount(db, ws.id) },
  };
}

// --- questions ---------------------------------------------------------------------
export async function listQuestions(db: DB, ws: Workspace) {
  const qs = await db.select().from(questions).where(eq(questions.workspaceId, ws.id)).orderBy(desc(questions.priority));
  const txs = await loadClassifyTxs(db, ws.id);
  const byId = new Map(txs.map((t) => [t.id, t]));
  return qs.map((q) => {
    const t = q.transactionId ? byId.get(q.transactionId) : undefined;
    return {
      id: q.id, kind: q.kind, prompt: q.prompt, options: q.options as QOption[], answer: q.answer, priority: q.priority,
      tx: t ? {
        date: prettyDate(t.timestamp, settingsOf(ws).timezone), day: calendarDate(t.timestamp, settingsOf(ws).timezone), chain: chainLabel(t.chain), explorer: explorerUrl(t.chain, t.txHash),
        legs: t.movements.filter((m) => !isFiat(m.assetKey)).map((m) => ({ direction: m.direction, amount: fmtAmount(m.amount), symbol: m.symbol, valueUsd: m.valueUsd?.toFixed(2) ?? null })),
      } : null,
    };
  });
}

export const AnswerSchema = z.object({
  value: z.string().min(1).max(60),
  input: z.object({
    address: z.string().trim().max(200).optional(),
    usd: z.string().trim().regex(/^\d+(\.\d+)?$/, "Enter a dollar amount like 1200.50. It can't be negative.").optional(),
    date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date like 2024-05-01").optional(),
  }).optional(),
});

async function userClassify(db: DB, transactionId: string, category: Category, rationale: string, details: Record<string, unknown> = {}) {
  const [prev] = await db.select().from(classifications).where(eq(classifications.transactionId, transactionId)).orderBy(desc(classifications.version)).limit(1);
  const keep = (prev?.details ?? {}) as Record<string, unknown>;
  await db.insert(classifications).values({
    transactionId, version: (prev?.version ?? 0) + 1, category, source: "user", ruleId: null, model: null, confidence: "1",
    rationale, details: { ...(keep.pairTransactionId && category === "self_transfer" ? { pairTransactionId: keep.pairTransactionId } : {}), ...details },
  });
}

export async function answerQuestion(db: DB, ws: Workspace, questionId: string, body: z.infer<typeof AnswerSchema>, via: "owner" | "client_link" = "owner") {
  const [q] = await db.select().from(questions).where(and(eq(questions.id, questionId), eq(questions.workspaceId, ws.id)));
  if (!q) throw new UserError("Question not found.", 404);
  const opt = (q.options as QOption[]).find((o) => o.value === body.value);
  if (!opt) throw new UserError("That isn't one of the options.");
  const input = body.input ?? {};
  if (input.address && looksLikeSecret(input.address, "address")) throw new UserError(SECRET_MESSAGE);
  if (opt.input === "usd" && !input.usd) throw new UserError("Enter a dollar amount.");
  if (opt.input === "date_usd" && (!input.usd || !input.date)) throw new UserError("Enter the date and the total you paid.");
  if (opt.effect.type === "manual_basis") {
    // Never store an answer the engine would have to ignore.
    const [sale] = q.transactionId ? await db.select({ timestamp: transactions.timestamp }).from(transactions).where(eq(transactions.id, q.transactionId)) : [];
    if (!sale) throw new UserError("We couldn't find the sale this question is about.");
    const check = checkManualBasis(input, sale.timestamp, settingsOf(ws).timezone);
    if (!check.ok) throw new UserError(check.message);
  }
  if (opt.input === "address" && !input.address && !(q.details as { counterparty?: string }).counterparty) throw new UserError("Enter the wallet address.");

  const said = `You said: ${opt.label}.`;
  let next: "computing" | "fetching" | "classifying" = "computing";
  const e = opt.effect;
  if (q.transactionId) {
    switch (e.type) {
      case "classify":
        if (opt.notSure) {
          await userClassify(db, q.transactionId, e.category, `You answered "Not sure", so we used the conservative default: ${CATEGORY_LABELS[e.category]}. You didn't say it was this.`, { ...(e.details ?? {}), notSureDefault: true });
        } else {
          await userClassify(db, q.transactionId, e.category, said, e.details ?? {});
        }
        break;
      case "sold_for_cash":
        await userClassify(db, q.transactionId, "sell", `${said} You received $${input.usd}.`, { proceedsUsd: input.usd });
        break;
      case "gift_received":
        await userClassify(db, q.transactionId, "gift_received", input.usd ? `${said} The giver's original cost was $${input.usd}.` : `${said} The giver's cost isn't known.`, input.usd ? { giftBasisUsd: input.usd } : {});
        break;
      case "add_wallet": {
        const address = input.address || (q.details as { counterparty?: string }).counterparty!;
        if (!detectAddressKind(address)) throw new UserError("That doesn't look like a wallet address.");
        await addAddressSources(db, ws.id, { address, label: "Added from a question" });
        if (q.kind !== "missing_basis") await userClassify(db, q.transactionId, e.category, `${said}`);
        next = "fetching";
        break;
      }
      case "manual_basis":
      case "accept_unknown":
        break;
      case "set_price":
      case "zero_price": {
        // Price answers are applied to the movement in the pricing stage, which reads this answer.
        const d = q.details as { assetKey?: string };
        const { movements } = await import("@/db/schema");
        await db.update(movements).set({ priceSource: null }).where(and(eq(movements.transactionId, q.transactionId), eq(movements.assetKey, d.assetKey ?? "")));
        next = "classifying";
        break;
      }
    }
  }
  await db.update(questions).set({ answer: { value: opt.value, label: opt.label, input, notSure: Boolean(opt.notSure) }, answeredAt: new Date() }).where(eq(questions.id, q.id));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "question_answered", data: { questionId: q.id, kind: q.kind, value: opt.value, via } });

  const open = await openQuestionCount(db, ws.id);
  if (next === "fetching") await setStatus(db, ws.id, "fetching", "", { approvedAt: null, approvedReportVersion: null });
  else if (next === "classifying") await setStatus(db, ws.id, "pricing", "", { approvedAt: null, approvedReportVersion: null });
  else await setStatus(db, ws.id, open > 0 ? "awaiting_answers" : "computing", "", { approvedAt: null, approvedReportVersion: null });
  return { open };
}

// --- who decided --------------------------------------------------------------------
type ClassRow = { source: string; ruleId: string | null; model: string | null; details: unknown };
export const isNotSureDefault = (c: ClassRow | undefined) => Boolean(c && c.source === "user" && (c.details as { notSureDefault?: boolean } | null)?.notSureDefault);
/** Short label for the UI. A "Not sure" answer is never shown as the user's own decision. */
export function decidedByLabel(c: ClassRow | undefined, detailed = false): string {
  if (!c) return "Pending";
  if (c.source === "rule") return detailed ? `Rule ${c.ruleId ?? ""}`.trim() : "Rule";
  if (c.source === "llm") return detailed ? `AI (${c.model ?? ""})` : "AI";
  return isNotSureDefault(c) ? "Default after 'Not sure'" : "You";
}
const categoryLabelFor = (c: (ClassRow & { category: string }) | undefined) =>
  `${CATEGORY_LABELS[(c?.category ?? "unknown") as Category]}${isNotSureDefault(c) ? " (default)" : ""}`;

// --- transactions ------------------------------------------------------------------
/**
 * What a transaction is worth, counted once. A swap or a transfer between your own wallets has
 * both sides recorded, so adding every leg would double it. Use the outgoing side when it is
 * priced, otherwise the incoming side (a purchase paid in dollars has no crypto going out).
 */
export function txValueUsd(movs: { direction: string; assetKey: string; valueUsd: InstanceType<typeof D> | null }[]) {
  const sum = (dir: string) => movs.filter((m) => m.direction === dir && !isFiat(m.assetKey) && m.valueUsd).reduce((a, m) => a.plus(m.valueUsd!), new D(0));
  const out = sum("out");
  return out.gt(0) ? out : sum("in");
}

export async function listTransactions(db: DB, ws: Workspace, opts: { q?: string; category?: string; page: number; pageSize: number }) {
  const txs = await loadClassifyTxs(db, ws.id);
  const cls = await loadLatestClassifications(db, ws.id);
  const { labels } = await loadSources(db, ws.id);
  const report = (ws.report ?? {}) as { txEffects?: Record<string, string> };
  const tz = settingsOf(ws).timezone;
  const qs = await db.select().from(questions).where(eq(questions.workspaceId, ws.id));
  const answerByTx = new Map<string, string>();
  for (const q of qs) if (q.transactionId && q.answer) answerByTx.set(q.transactionId, (q.answer as { label: string }).label);
  let rows = txs.map((t) => {
    const c = cls.get(t.id);
    const impact = txValueUsd(t.movements);
    return {
      id: t.id, date: t.timestamp.toISOString(), dateLabel: prettyDate(t.timestamp, tz), timeLabel: formatInTimeZone(t.timestamp, tz, "HH:mm") + ` ${tz}`, chain: chainLabel(t.chain), txHash: t.txHash, explorer: explorerUrl(t.chain, t.txHash),
      summary: legsSummary(t), category: c?.category ?? "unknown", categoryLabel: categoryLabelFor(c), notSureDefault: isNotSureDefault(c),
      decidedBy: decidedByLabel(c), ruleId: c?.ruleId ?? null, model: c?.model ?? null,
      confidence: c ? Number(c.confidence) : 0, rationale: c?.rationale ?? "", usdImpact: impact.toFixed(2), effect: report.txEffects?.[t.id] ?? "",
      answer: answerByTx.get(t.id) ?? null,
      wallets: [...new Set(t.movements.map((m) => labels[m.sourceId] ?? ""))].filter(Boolean),
      legs: t.movements.map((m) => ({ direction: m.direction, amount: fmtAmount(m.amount, 18), symbol: m.symbol, valueUsd: m.valueUsd?.toFixed(2) ?? null, wallet: labels[m.sourceId] ?? "", counterparty: m.counterparty, priceSource: m.priceSource })),
      fee: t.feeAmount ? `${fmtAmount(t.feeAmount, 18)} ${t.chain === "solana" ? "SOL" : t.chain === "bitcoin" ? "BTC" : t.chain === "polygon" ? "POL" : t.chain.startsWith("exchange:") ? "" : "ETH"}`.trim() : null,
    };
  });
  if (opts.category) rows = rows.filter((r) => r.category === opts.category);
  if (opts.q) {
    const q = opts.q.toLowerCase();
    rows = rows.filter((r) => [r.summary, r.txHash, r.categoryLabel, r.chain, r.rationale, ...r.wallets].join(" ").toLowerCase().includes(q));
  }
  rows.reverse();
  const total = rows.length;
  return { total, rows: rows.slice((opts.page - 1) * opts.pageSize, opts.page * opts.pageSize) };
}

export const OverrideSchema = z.object({ category: z.enum(CATEGORIES).refine((c) => c !== "unknown", "Pick a category") });

export async function overrideClassification(db: DB, ws: Workspace, txId: string, category: Category) {
  const [t] = await db.select().from(transactions).where(and(eq(transactions.id, txId), eq(transactions.workspaceId, ws.id)));
  if (!t) throw new UserError("Transaction not found.", 404);
  await userClassify(db, txId, category, `You changed this to "${CATEGORY_LABELS[category]}".`);
  // An override answers any open question about this transaction.
  const open = await db.select().from(questions).where(and(eq(questions.transactionId, txId), eq(questions.workspaceId, ws.id)));
  for (const q of open) if (!q.answer && q.kind !== "missing_price" && q.kind !== "missing_basis") {
    await db.update(questions).set({ answer: { value: "override", label: `Changed to ${CATEGORY_LABELS[category]}`, notSure: false }, answeredAt: new Date() }).where(eq(questions.id, q.id));
  }
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "classification_override", data: { txId, category } });
  const left = await openQuestionCount(db, ws.id);
  await setStatus(db, ws.id, left > 0 ? "awaiting_answers" : "computing", "", { approvedAt: null, approvedReportVersion: null });
}

// --- settings ----------------------------------------------------------------------
export const SettingsSchema = z.object({
  taxYear: z.number().int().min(2015).max(2100),
  timezone: z.string().min(1).max(64).refine((tz) => { try { Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone"),
  lotMethod: z.enum(["FIFO", "HIFO"]),
  feeTreatment: z.enum(["adjust", "ignore"]),
  gasDisposal: z.boolean(),
  combineFeeLines: z.boolean(),
  wrapTaxable: z.boolean(),
  depositTaxable: z.boolean(),
  bridgeAsSelfTransfer: z.boolean(),
  spamThresholdRecipients: z.number().int().min(2).max(10000),
});

export async function updateSettings(db: DB, ws: Workspace, s: Settings) {
  const prev = settingsOf(ws);
  await db.update(workspaces).set({ settings: s, taxYear: s.taxYear }).where(eq(workspaces.id, ws.id));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "settings_changed", data: { before: prev, after: s } });
  if (ws.status === "created" || ws.status === "fetching" || ws.status === "normalizing" || ws.status === "pricing") return;
  const reclassify = prev.spamThresholdRecipients !== s.spamThresholdRecipients;
  const open = await openQuestionCount(db, ws.id);
  await setStatus(db, ws.id, reclassify ? "classifying" : open > 0 ? "awaiting_answers" : "computing", "", { approvedAt: null, approvedReportVersion: null });
}

// --- review, approval, reports -------------------------------------------------------
export async function loadEvents(db: DB, ws: Workspace, version: number): Promise<TaxEvent[]> {
  const rows = await db.select().from(taxEvents).where(and(eq(taxEvents.workspaceId, ws.id), eq(taxEvents.reportVersion, version)));
  return rows.map((r) => r.kind === "disposal"
    ? ({
        kind: "disposal", transactionId: r.transactionId, sourceId: r.sourceId, assetKey: r.assetKey, symbol: r.symbol, amount: new D(r.amount),
        acquiredAt: r.acquiredAt!, disposedAt: r.disposedAt!, proceedsUsd: new D(r.proceedsUsd!), costBasisUsd: new D(r.costBasisUsd!), gainUsd: new D(r.gainUsd!),
        term: r.term!, lotId: r.lotId ?? "", basisUnknown: r.basisUnknown, isFee: r.isFee,
      } satisfies DisposalEvent)
    : ({
        kind: "income", transactionId: r.transactionId, sourceId: r.sourceId, assetKey: r.assetKey, symbol: r.symbol, amount: new D(r.amount),
        receivedAt: r.receivedAt!, valueUsd: new D(r.valueUsd!), incomeType: r.incomeType!,
      } satisfies IncomeEvent));
}

export function reportVersionFor(ws: Workspace): number {
  return ws.status === "approved" && ws.approvedReportVersion ? ws.approvedReportVersion : ws.reportVersion;
}

export async function reviewData(db: DB, ws: Workspace) {
  const settings = settingsOf(ws);
  const version = reportVersionFor(ws);
  const events = (await loadEvents(db, ws, version)).filter((e) => yearOf(e.kind === "disposal" ? e.disposedAt : e.receivedAt, settings.timezone) === settings.taxYear);
  const money = summarize(events, settings.taxYear);
  const txs = await loadClassifyTxs(db, ws.id);
  const cls = await loadLatestClassifications(db, ws.id);
  const qs = await db.select().from(questions).where(eq(questions.workspaceId, ws.id));
  const report = (ws.report ?? {}) as { warnings?: { transactionId: string | null; code: string; message: string }[]; txEffects?: Record<string, string> };
  const byTx = new Map(txs.map((t) => [t.id, t]));

  // Biggest decisions: top 5 transactions by USD impact of their tax events.
  const impact = new Map<string, InstanceType<typeof D>>();
  for (const e of events) {
    const v = e.kind === "disposal" ? e.gainUsd.abs() : e.valueUsd;
    impact.set(e.transactionId, (impact.get(e.transactionId) ?? new D(0)).plus(v));
  }
  const biggest = [...impact.entries()].sort((a, b) => b[1].cmp(a[1])).slice(0, 5).map(([id, v]) => {
    const t = byTx.get(id);
    const c = cls.get(id);
    return {
      id, date: t ? prettyDate(t.timestamp, settings.timezone) : "", summary: t ? legsSummary(t) : "", category: categoryLabelFor(c),
      decidedBy: c ? decidedByLabel(c) : "", rationale: c?.rationale ?? "", impact: v.toFixed(2), effect: report.txEffects?.[id] ?? "",
    };
  });

  const notSure = qs.filter((q) => (q.answer as { notSure?: boolean } | null)?.notSure).map((q) => ({ prompt: q.prompt, answer: (q.answer as { label: string }).label }));
  const missingPriceZero = txs.flatMap((t) => t.movements.filter((m) => m.priceSource === "missing" && cls.get(t.id)?.category !== "spam").map((m) => `${fmtAmount(m.amount)} ${m.symbol} on ${prettyDate(t.timestamp, settings.timezone)}`));
  const warnings = (report.warnings ?? []).filter((w) => w.code !== "missing_price");
  const answered = qs.filter((q) => q.answer).length;
  return {
    taxYear: settings.taxYear, status: ws.status, approvedAt: ws.approvedAt, reportVersion: version, money, biggest,
    warnings: {
      unknownBasis: warnings.filter((w) => w.code === "unknown_basis").map((w) => w.message),
      notSure, missingPriceZero,
      other: warnings.filter((w) => w.code !== "unknown_basis").map((w) => w.message),
    },
    counts: {
      transactions: txs.length,
      autoClassified: [...cls.values()].filter((c) => c.source !== "user").length,
      answeredByUser: answered,
      notSure: notSure.length,
      basisUnknownEvents: money.basisUnknown.count,
      basisUnknownProceeds: money.basisUnknown.proceeds,
    },
  };
}

export async function approve(db: DB, ws: Workspace) {
  if (ws.status !== "ready_for_review") throw new UserError("Results aren't ready to approve yet.");
  await db.update(workspaces).set({ status: "approved", approvedAt: new Date(), approvedReportVersion: ws.reportVersion }).where(eq(workspaces.id, ws.id));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "approved", data: { reportVersion: ws.reportVersion, acknowledged: "I reviewed these results. I understand this is software output, not tax advice." } });
}

export async function buildReport(db: DB, ws: Workspace, type: "form8949" | "income" | "audit" | "summary" | "reconciliation"): Promise<{ filename: string; body: string; contentType: string }> {
  const settings = settingsOf(ws);
  const version = reportVersionFor(ws);
  const draft = ws.status !== "approved";
  const all = await loadEvents(db, ws, version);
  const events = all.filter((e) => yearOf(e.kind === "disposal" ? e.disposedAt : e.receivedAt, settings.timezone) === settings.taxYear);
  const { labels } = await loadSources(db, ws.id);
  const txRows = await db.select({ id: transactions.id, txHash: transactions.txHash, chain: transactions.chain }).from(transactions).where(eq(transactions.workspaceId, ws.id));
  const hashOf = new Map(txRows.map((t) => [t.id, t.chain.startsWith("exchange:") ? "" : t.txHash]));
  const { checkBrokerForms, reconciliationReport } = await import("./broker");
  const { reportingByTx } = await checkBrokerForms(db, ws);
  const ctx = { draft, timezone: settings.timezone, walletLabel: (id: string) => labels[id] ?? "", txHash: (id: string) => hashOf.get(id) ?? "", reportingFor: (id: string) => reportingByTx.get(id), combineFees: settings.combineFeeLines };
  const y = settings.taxYear;
  const suffix = draft ? "_DRAFT" : "";
  if (type === "reconciliation") return { filename: `form1099da_check_${y}${suffix}.csv`, body: await reconciliationReport(db, ws, draft), contentType: "text/csv" };
  if (type === "form8949") return { filename: `form8949_${y}${suffix}.csv`, body: form8949Csv(events, ctx), contentType: "text/csv" };
  if (type === "income") return { filename: `income_${y}${suffix}.csv`, body: incomeCsv(events, ctx), contentType: "text/csv" };
  if (type === "summary") {
    const r = await reviewData(db, ws);
    const body = JSON.stringify({
      preparedBy: (await import("@/config/app")).DISCLAIMER, draft, taxYear: y, reportVersion: version,
      shortTermGainLoss: r.money.shortTerm.gain, longTermGainLoss: r.money.longTerm.gain, totalIncome: r.money.income.total,
      exact: { shortTerm: r.money.shortTerm.gainExact, longTerm: r.money.longTerm.gainExact, income: r.money.income.totalExact },
      transactions: r.counts.transactions, autoClassified: r.counts.autoClassified, answeredByUser: r.counts.answeredByUser,
      notSureDefaults: r.counts.notSure, basisUnknownEvents: r.counts.basisUnknownEvents, basisUnknownProceeds: r.counts.basisUnknownProceeds,
    }, null, 2);
    return { filename: `summary_${y}${suffix}.json`, body, contentType: "application/json" };
  }
  // audit trail: every transaction, with who decided and why
  const txs = await loadClassifyTxs(db, ws.id);
  const cls = await loadLatestClassifications(db, ws.id);
  const qs = await db.select().from(questions).where(eq(questions.workspaceId, ws.id));
  const report = (ws.report ?? {}) as { txEffects?: Record<string, string> };
  const answers = new Map<string, string>();
  for (const q of qs) if (q.transactionId && q.answer) answers.set(q.transactionId, [answers.get(q.transactionId), (q.answer as { label: string }).label].filter(Boolean).join("; "));
  const rows: AuditRow[] = txs
    .filter((t) => yearOf(t.timestamp, settings.timezone) <= y)
    .map((t) => {
      const c = cls.get(t.id);
      return {
        date: reportDate(t.timestamp, settings.timezone), chain: chainLabel(t.chain), txHash: t.chain.startsWith("exchange:") ? "" : t.txHash,
        wallets: [...new Set(t.movements.map((m) => labels[m.sourceId]))].join("; "), legs: legsSummary(t),
        category: categoryLabelFor(c), decidedBy: c ? decidedByLabel(c, true) : "",
        confidence: c ? Number(c.confidence).toFixed(2) : "", reasoning: c?.rationale ?? "", answer: answers.get(t.id) ?? "", effect: report.txEffects?.[t.id] ?? "",
      };
    });
  return { filename: `audit_trail_${y}${suffix}.csv`, body: auditCsv(rows, draft), contentType: "text/csv" };
}

export { decOrNull };
