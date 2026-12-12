/**
 * Report builders. Pure: input rows in, CSV text out.
 * Full precision internally; every USD output is rounded to cents (ROUND_HALF_EVEN) per line,
 * and totals are the sum of the rounded lines.
 */
import Papa from "papaparse";
import { DISCLAIMER } from "@/config/app";
import { boxFor, FORM_8949_NOTE, type Reporting1099 } from "@/config/form8949";
import { D, type Dec, cents, fmtAmount } from "@/lib/util/decimal";
import { reportDate } from "@/lib/util/time";
import type { DisposalEvent, IncomeEvent, TaxEvent } from "./types";

export interface MoneySummary {
  taxYear: number;
  shortTerm: { proceeds: string; basis: string; gain: string; gainExact: string; lines: number };
  longTerm: { proceeds: string; basis: string; gain: string; gainExact: string; lines: number };
  income: { total: string; totalExact: string; lines: number };
  basisUnknown: { count: number; proceeds: string };
}

export function roundedLine(e: DisposalEvent) {
  const proceeds = cents(e.proceedsUsd);
  const basis = cents(e.costBasisUsd);
  return { proceeds, basis, gain: proceeds.minus(basis) };
}

export function summarize(events: TaxEvent[], taxYear: number): MoneySummary {
  const part = (term: "short" | "long") => {
    const ds = events.filter((e): e is DisposalEvent => e.kind === "disposal" && e.term === term);
    let p = new D(0), b = new D(0), g = new D(0), exact = new D(0);
    for (const e of ds) {
      const r = roundedLine(e);
      p = p.plus(r.proceeds); b = b.plus(r.basis); g = g.plus(r.gain); exact = exact.plus(e.gainUsd);
    }
    return { proceeds: p.toFixed(2), basis: b.toFixed(2), gain: g.toFixed(2), gainExact: cents(exact).toFixed(2), lines: ds.length };
  };
  const inc = events.filter((e): e is IncomeEvent => e.kind === "income");
  const unknown = events.filter((e): e is DisposalEvent => e.kind === "disposal" && e.basisUnknown);
  return {
    taxYear,
    shortTerm: part("short"),
    longTerm: part("long"),
    income: {
      total: inc.reduce((a, e) => a.plus(cents(e.valueUsd)), new D(0)).toFixed(2),
      totalExact: cents(inc.reduce((a, e) => a.plus(e.valueUsd), new D(0))).toFixed(2),
      lines: inc.length,
    },
    basisUnknown: { count: unknown.length, proceeds: unknown.reduce((a, e) => a.plus(cents(e.proceedsUsd)), new D(0)).toFixed(2) },
  };
}

/**
 * Notes go after the data, never before the header row, so the file imports cleanly into
 * spreadsheets and tax software. Each file also has a Status column on every row.
 */
function footer(draft: boolean, extra: string[] = []): string[][] {
  return [[], ...extra.map((n) => [n]), [DISCLAIMER], ...(draft ? [["DRAFT: these results have not been approved yet."]] : [])];
}

const status = (draft: boolean) => (draft ? "DRAFT" : "Approved");

const toCsv = (rows: (string | number)[][]) => Papa.unparse(rows, { newline: "\r\n" }) + "\r\n";

export interface ReportContext {
  draft: boolean;
  timezone: string;
  walletLabel: (sourceId: string) => string;
  txHash: (txId: string) => string;
  /** How a sale was reported to the IRS, from a matched Form 1099-DA. Unmatched sales default to "not reported". */
  reportingFor?: (txId: string) => Reporting1099 | undefined;
  /** Combine network-fee disposals into one line per wallet, asset and day. */
  combineFees?: boolean;
}

const BOX_ORDER = ["G", "H", "I", "J", "K", "L"];

export interface Form8949Line {
  part: "I" | "II"; box: string; description: string; acquired: string; sold: string; soldAt: number;
  proceeds: Dec; basis: Dec; gain: Dec; wallet: string; txHash: string;
}

/** Form 8949 lines: zero lines dropped, fee lines optionally combined, sorted by box then date. */
export function form8949Lines(events: TaxEvent[], ctx: ReportContext): Form8949Line[] {
  const ds = events.filter((e): e is DisposalEvent => e.kind === "disposal");
  const lines: Form8949Line[] = [];
  const feeGroups = new Map<string, { e: DisposalEvent; box: string; amount: Dec; proceeds: Dec; basis: Dec; acquired: Set<string>; count: number; hashes: Set<string> }>();
  for (const e of ds) {
    const r = roundedLine(e);
    if (r.proceeds.isZero() && r.basis.isZero()) continue; // nothing to report
    const box = boxFor(e.term, ctx.reportingFor?.(e.transactionId));
    const sold = reportDate(e.disposedAt, ctx.timezone);
    if (e.isFee && ctx.combineFees && !e.basisUnknown) {
      const key = [box, e.sourceId, e.assetKey, sold].join("|");
      const g = feeGroups.get(key) ?? { e, box, amount: new D(0), proceeds: new D(0), basis: new D(0), acquired: new Set<string>(), count: 0, hashes: new Set<string>() };
      g.amount = g.amount.plus(e.amount); g.proceeds = g.proceeds.plus(r.proceeds); g.basis = g.basis.plus(r.basis);
      g.acquired.add(reportDate(e.acquiredAt, ctx.timezone)); g.count += 1;
      const h = ctx.txHash(e.transactionId); if (h) g.hashes.add(h);
      feeGroups.set(key, g);
      continue;
    }
    lines.push({
      part: e.term === "short" ? "I" : "II", box,
      description: `${fmtAmount(e.amount, 18).replace(/,/g, "")} ${e.symbol}${e.isFee ? " (network fee)" : ""}${e.basisUnknown ? " (cost unknown)" : ""}`,
      acquired: reportDate(e.acquiredAt, ctx.timezone), sold, soldAt: e.disposedAt.getTime(),
      proceeds: r.proceeds, basis: r.basis, gain: r.gain, wallet: ctx.walletLabel(e.sourceId), txHash: ctx.txHash(e.transactionId),
    });
  }
  for (const g of feeGroups.values()) {
    const { e } = g;
    lines.push({
      part: e.term === "short" ? "I" : "II", box: g.box,
      description: `${fmtAmount(g.amount, 18).replace(/,/g, "")} ${e.symbol} (network fees${g.count > 1 ? `, ${g.count} combined` : ""})`,
      acquired: g.acquired.size === 1 ? [...g.acquired][0]! : "VARIOUS", sold: reportDate(e.disposedAt, ctx.timezone), soldAt: e.disposedAt.getTime(),
      proceeds: g.proceeds, basis: g.basis, gain: g.proceeds.minus(g.basis), wallet: ctx.walletLabel(e.sourceId), txHash: g.hashes.size === 1 ? [...g.hashes][0]! : "",
    });
  }
  return lines.sort((a, b) => BOX_ORDER.indexOf(a.box) - BOX_ORDER.indexOf(b.box) || a.soldAt - b.soldAt || a.description.localeCompare(b.description));
}

export function form8949Csv(events: TaxEvent[], ctx: ReportContext): string {
  const lines = form8949Lines(events, ctx);
  const st = status(ctx.draft);
  const rows: (string | number)[][] = [["Part", "Box", "Description", "Date acquired", "Date sold or disposed", "Proceeds", "Cost or other basis", "Adjustment code", "Adjustment amount", "Gain or loss", "Wallet", "Tx hash", "Status"]];
  let tp = new D(0), tb = new D(0), tg = new D(0);
  for (const l of lines) {
    tp = tp.plus(l.proceeds); tb = tb.plus(l.basis); tg = tg.plus(l.gain);
    rows.push([l.part, l.box, l.description, l.acquired, l.sold, l.proceeds.toFixed(2), l.basis.toFixed(2), "", "", l.gain.toFixed(2), l.wallet, l.txHash, st]);
  }
  rows.push([], ["Total", "", "", "", "", tp.toFixed(2), tb.toFixed(2), "", "", tg.toFixed(2), "", "", ""]);
  rows.push(...footer(ctx.draft, ["Each box goes on its own Form 8949 page. Lines are sorted by box.", FORM_8949_NOTE]));
  return toCsv(rows);
}

export function incomeCsv(events: TaxEvent[], ctx: ReportContext): string {
  const inc = events.filter((e): e is IncomeEvent => e.kind === "income").sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
  const st = status(ctx.draft);
  const rows: (string | number)[][] = [["Date", "Asset", "Amount", "USD value", "Type", "Wallet", "Tx hash", "Status"]];
  let total: Dec = new D(0);
  for (const e of inc) {
    const v = cents(e.valueUsd);
    total = total.plus(v);
    rows.push([reportDate(e.receivedAt, ctx.timezone), e.symbol, e.amount.toFixed(), v.toFixed(2), e.incomeType, ctx.walletLabel(e.sourceId), ctx.txHash(e.transactionId), st]);
  }
  rows.push([], ["Total", "", "", total.toFixed(2), "", "", "", ""]);
  rows.push(...footer(ctx.draft));
  return toCsv(rows);
}

export interface AuditRow {
  date: string; chain: string; txHash: string; wallets: string; legs: string; category: string; decidedBy: string;
  confidence: string; reasoning: string; answer: string; effect: string;
}

export function auditCsv(rows: AuditRow[], draft: boolean): string {
  const st = status(draft);
  return toCsv([
    ["Date", "Chain", "Tx hash", "Wallet(s)", "Legs", "Category", "Decided by", "Confidence", "Reasoning", "Answer given", "Tax effect", "Status"],
    ...rows.map((r) => [r.date, r.chain, r.txHash, r.wallets, r.legs, r.category, r.decidedBy, r.confidence, r.reasoning, r.answer, r.effect, st]),
    ...footer(draft),
  ]);
}

export interface ReconCsvLine {
  broker: string; asset: string; units: string; dateSold: string; brokerProceeds: string; brokerBasis: string; brokerGain: string;
  ourProceeds: string; ourBasis: string; ourGain: string; gap: string; box: string; status: string; note: string;
}

export function reconciliationCsv(lines: ReconCsvLine[], draft: boolean): string {
  const st = status(draft);
  return toCsv([
    ["Broker", "Asset", "Units", "Date sold", "1099-DA proceeds", "1099-DA basis", "Gain implied by 1099-DA", "Your proceeds", "Your basis", "Your gain or loss", "Difference in gain", "Form 8949 box", "Match", "Note", "Status"],
    ...lines.map((l) => [l.broker, l.asset, l.units, l.dateSold, l.brokerProceeds, l.brokerBasis, l.brokerGain, l.ourProceeds, l.ourBasis, l.ourGain, l.gap, l.box, l.status, l.note, st]),
    ...footer(draft, ["Checks each Form 1099-DA line against your records. It does not change your results."]),
  ]);
}
