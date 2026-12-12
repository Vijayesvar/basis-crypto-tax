/** Broker Form 1099-DA uploads and the check against our own results. */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import Papa from "papaparse";
import type { DB } from "@/db/client";
import { auditLog, brokerForms, sources, workspaces } from "@/db/schema";
import { boxFor, type Reporting1099 } from "@/config/form8949";
import { parse1099Da, type Form1099DaLine } from "@/lib/ingest/form1099da";
import { CsvFormatError } from "@/lib/ingest/csv/types";
import { csvContainsSecret, looksLikeSecret, SECRET_MESSAGE } from "@/lib/security/secretDetector";
import { reconcile1099Da, type ReconResult } from "@/lib/tax/reconcile1099da";
import { reconciliationCsv, type ReconCsvLine } from "@/lib/tax/reports";
import { prettyDate, yearOf } from "@/lib/util/time";
import { setStatus } from "@/lib/pipeline/advance";
import { settingsOf, type Workspace } from "./data";
import { loadEvents, reportVersionFor, UserError } from "./workspace";

export const BrokerUploadSchema = z.object({
  broker: z.string().trim().min(1, "Name the broker, for example Coinbase.").max(60),
  sourceId: z.string().uuid().nullable(),
});

export async function uploadBrokerForm(db: DB, ws: Workspace, input: z.infer<typeof BrokerUploadSchema> & { text: string }) {
  if (looksLikeSecret(input.broker, "free_text")) throw new UserError(SECRET_MESSAGE);
  const flat = Papa.parse<Record<string, string>>(input.text, { header: true, skipEmptyLines: true }).data;
  if (csvContainsSecret(flat)) throw new UserError(SECRET_MESSAGE);
  let lines: Form1099DaLine[];
  try {
    lines = parse1099Da(input.text);
  } catch (e) {
    if (e instanceof CsvFormatError) throw new UserError(e.message);
    throw e;
  }
  if (input.sourceId) {
    const [s] = await db.select().from(sources).where(and(eq(sources.id, input.sourceId), eq(sources.workspaceId, ws.id)));
    if (!s) throw new UserError("That source isn't in this workspace.");
  }
  const [f] = await db.insert(brokerForms).values({ workspaceId: ws.id, sourceId: input.sourceId, broker: input.broker, lines }).returning();
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "form_1099da_uploaded", data: { broker: input.broker, lines: lines.length } });
  await unapproveForBoxChange(db, ws);
  return { id: f!.id, lines: lines.length };
}

export async function removeBrokerForm(db: DB, ws: Workspace, formId: string) {
  if (!z.string().uuid().safeParse(formId).success) throw new UserError("Form not found.", 404);
  await db.delete(brokerForms).where(and(eq(brokerForms.id, formId), eq(brokerForms.workspaceId, ws.id)));
  await db.insert(auditLog).values({ workspaceId: ws.id, actor: "user", action: "form_1099da_removed", data: { formId } });
  await unapproveForBoxChange(db, ws);
}

/** Form 8949 boxes depend on the 1099-DA, so approved results go back to review when a form changes. */
async function unapproveForBoxChange(db: DB, ws: Workspace) {
  const [cur] = await db.select().from(workspaces).where(eq(workspaces.id, ws.id));
  if (cur?.status === "approved") await setStatus(db, ws.id, "ready_for_review", "", { approvedAt: null, approvedReportVersion: null });
}

export interface FormCheck {
  id: string; broker: string; sourceId: string | null; sourceLabel: string | null; createdAt: Date; result: ReconResult;
  /** True until the workspace has calculated results to check against. */
  pending: boolean;
}

export async function checkBrokerForms(db: DB, ws: Workspace): Promise<{ forms: FormCheck[]; reportingByTx: Map<string, Reporting1099> }> {
  const forms = await db.select().from(brokerForms).where(eq(brokerForms.workspaceId, ws.id));
  const reportingByTx = new Map<string, Reporting1099>();
  if (!forms.length) return { forms: [], reportingByTx };
  const srcs = await db.select().from(sources).where(eq(sources.workspaceId, ws.id));
  const label = new Map(srcs.map((s) => [s.id, s.label]));
  const labelFor = (id: string | null) => (id ? label.get(id) ?? null : null);
  if (ws.reportVersion === 0) {
    return { forms: forms.map((f) => ({ id: f.id, broker: f.broker, sourceId: f.sourceId, sourceLabel: labelFor(f.sourceId), createdAt: f.createdAt, result: emptyResult(f.lines as Form1099DaLine[]), pending: true })), reportingByTx };
  }
  const settings = settingsOf(ws);
  const events = (await loadEvents(db, ws, reportVersionFor(ws))).filter((e) => e.kind === "disposal" && yearOf(e.disposedAt, settings.timezone) === settings.taxYear);
  const out: FormCheck[] = forms.map((f) => {
    const result = reconcile1099Da(f.lines as Form1099DaLine[], events, { timezone: settings.timezone, sourceIds: f.sourceId ? [f.sourceId] : null, taxYear: settings.taxYear });
    for (const l of result.lines) if (l.ours && l.reporting) reportingByTx.set(l.ours.transactionId, l.reporting);
    return { id: f.id, broker: f.broker, sourceId: f.sourceId, sourceLabel: labelFor(f.sourceId), createdAt: f.createdAt, result, pending: false };
  });
  return { forms: out, reportingByTx };
}

function emptyResult(lines: Form1099DaLine[]): ReconResult {
  return {
    lines: lines.map((l) => ({ line: l, status: "not_found", message: "We check this form once your results are calculated.", ours: null, brokerGain: l.proceeds, gainGap: null, reporting: null })),
    totals: { lines: lines.length, matched: 0, notFound: 0, needsAttention: 0, brokerProceeds: "0.00", brokerBasis: "0.00", brokerGain: "0.00", ourGainMatched: "0.00", overstatement: "0.00" },
    unlisted: [],
  };
}

const STATUS_LABEL: Record<string, string> = {
  matched: "Matches", basis_missing: "Basis not reported", basis_differs: "Basis differs", proceeds_differ: "Proceeds differ", not_found: "Not in your records",
};

export function brokerCheckForClient(forms: FormCheck[]) {
  return forms.map((f) => ({
    id: f.id, broker: f.broker, sourceLabel: f.sourceLabel, pending: f.pending, totals: f.result.totals,
    unlisted: f.result.unlisted.map((u) => ({ ...u, dateLabel: prettyDate(new Date(`${u.date}T12:00:00Z`), "UTC") })),
    lines: f.result.lines.map((l) => ({
      line: l.line.line, asset: l.line.asset, units: l.line.units, dateSold: prettyDate(new Date(`${l.line.dateSold}T12:00:00Z`), "UTC"),
      brokerProceeds: l.line.proceeds, brokerBasis: l.line.basis, brokerGain: l.brokerGain, ours: l.ours, gainGap: l.gainGap,
      status: l.status, statusLabel: STATUS_LABEL[l.status], message: l.message,
      box: l.ours && l.reporting ? boxFor(l.ours.term, l.reporting) : null,
    })),
  }));
}

export async function reconciliationReport(db: DB, ws: Workspace, draft: boolean): Promise<string> {
  const { forms } = await checkBrokerForms(db, ws);
  const rows: ReconCsvLine[] = forms.flatMap((f) => f.result.lines.map((l) => ({
    broker: f.broker, asset: l.line.asset, units: l.line.units, dateSold: l.line.dateSold, brokerProceeds: l.line.proceeds, brokerBasis: l.line.basis ?? "",
    brokerGain: l.brokerGain, ourProceeds: l.ours?.proceeds ?? "", ourBasis: l.ours?.basis ?? "", ourGain: l.ours?.gain ?? "", gap: l.gainGap ?? "",
    box: l.ours && l.reporting ? boxFor(l.ours.term, l.reporting) : "", status: STATUS_LABEL[l.status] ?? l.status, note: l.message,
  })));
  return reconciliationCsv(rows, draft);
}
