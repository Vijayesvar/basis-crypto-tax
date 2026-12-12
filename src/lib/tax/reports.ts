/**
 * Report builders. Pure: input rows in, CSV text out.
 * Full precision internally; every USD output is rounded to cents (ROUND_HALF_EVEN) per line,
 * and totals are the sum of the rounded lines.
 */
import Papa from "papaparse";
import { DISCLAIMER } from "@/config/app";
import { boxFor, FORM_8949_NOTE } from "@/config/form8949";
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

function preamble(draft: boolean): string[][] {
  const rows = [[DISCLAIMER]];
  if (draft) rows.push(["DRAFT: these results have not been approved yet."]);
  rows.push([]);
  return rows;
}

const toCsv = (rows: (string | number)[][]) => Papa.unparse(rows, { newline: "\r\n" }) + "\r\n";

export interface ReportContext {
  draft: boolean;
  timezone: string;
  walletLabel: (sourceId: string) => string;
  txHash: (txId: string) => string;
}

export function form8949Csv(events: TaxEvent[], ctx: ReportContext): string {
  const ds = events.filter((e): e is DisposalEvent => e.kind === "disposal")
    .sort((a, b) => (a.term === b.term ? a.disposedAt.getTime() - b.disposedAt.getTime() : a.term === "short" ? -1 : 1));
  const rows: (string | number)[][] = [...preamble(ctx.draft), [FORM_8949_NOTE], []];
  rows.push(["Part", "Box", "Description", "Date acquired", "Date sold or disposed", "Proceeds", "Cost or other basis", "Adjustment code", "Adjustment amount", "Gain or loss", "Wallet", "Tx hash"]);
  let tp = new D(0), tb = new D(0), tg = new D(0);
  for (const e of ds) {
    const r = roundedLine(e);
    tp = tp.plus(r.proceeds); tb = tb.plus(r.basis); tg = tg.plus(r.gain);
    rows.push([
      e.term === "short" ? "I" : "II", boxFor(e.term), `${fmtAmount(e.amount, 18).replace(/,/g, "")} ${e.symbol}${e.isFee ? " (network fee)" : ""}${e.basisUnknown ? " (cost unknown)" : ""}`,
      reportDate(e.acquiredAt, ctx.timezone), reportDate(e.disposedAt, ctx.timezone), r.proceeds.toFixed(2), r.basis.toFixed(2), "", "", r.gain.toFixed(2),
      ctx.walletLabel(e.sourceId), ctx.txHash(e.transactionId),
    ]);
  }
  rows.push([], ["Total", "", "", "", "", tp.toFixed(2), tb.toFixed(2), "", "", tg.toFixed(2), "", ""]);
  return toCsv(rows);
}

export function incomeCsv(events: TaxEvent[], ctx: ReportContext): string {
  const inc = events.filter((e): e is IncomeEvent => e.kind === "income").sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
  const rows: (string | number)[][] = [...preamble(ctx.draft), ["Date", "Asset", "Amount", "USD value", "Type", "Wallet", "Tx hash"]];
  let total: Dec = new D(0);
  for (const e of inc) {
    const v = cents(e.valueUsd);
    total = total.plus(v);
    rows.push([reportDate(e.receivedAt, ctx.timezone), e.symbol, e.amount.toFixed(), v.toFixed(2), e.incomeType, ctx.walletLabel(e.sourceId), ctx.txHash(e.transactionId)]);
  }
  rows.push([], ["Total", "", "", total.toFixed(2), "", "", ""]);
  return toCsv(rows);
}

export interface AuditRow {
  date: string; chain: string; txHash: string; wallets: string; legs: string; category: string; decidedBy: string;
  confidence: string; reasoning: string; answer: string; effect: string;
}

export function auditCsv(rows: AuditRow[], draft: boolean): string {
  return toCsv([
    ...preamble(draft),
    ["Date", "Chain", "Tx hash", "Wallet(s)", "Legs", "Category", "Decided by", "Confidence", "Reasoning", "Answer given", "Tax effect"],
    ...rows.map((r) => [r.date, r.chain, r.txHash, r.wallets, r.legs, r.category, r.decidedBy, r.confidence, r.reasoning, r.answer, r.effect]),
  ]);
}
