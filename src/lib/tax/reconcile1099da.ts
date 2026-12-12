/**
 * Checks a broker's Form 1099-DA against our own disposals. Pure: lines and events in, results out.
 *
 * Matching: same asset symbol, sale date within one day (brokers may date in another time zone), units within 0.5%.
 * Our side is the sum of all lots disposed in one transaction (a sale can draw from several lots). Fee-only
 * disposals (network gas) are not broker sales and are ignored.
 *
 * The result never changes gains. It flags where the broker form disagrees with the books, and says which
 * Form 8949 box each matched sale belongs in (G/J basis reported, H/K basis not reported).
 */
import { D, type Dec, cents } from "@/lib/util/decimal";
import { calendarDate } from "@/lib/util/time";
import type { Reporting1099 } from "@/config/form8949";
import type { Form1099DaLine } from "@/lib/ingest/form1099da";
import type { DisposalEvent, TaxEvent } from "./types";

export type LineStatus = "matched" | "basis_missing" | "basis_differs" | "proceeds_differ" | "not_found";

export interface ReconLine {
  line: Form1099DaLine;
  status: LineStatus;
  message: string;
  ours: { transactionId: string; proceeds: string; basis: string; gain: string; term: "short" | "long" } | null;
  brokerGain: string;
  /** brokerGain minus our gain, when matched. Positive means the 1099-DA alone would overstate gains. */
  gainGap: string | null;
  reporting: Reporting1099 | null;
}

export interface ReconResult {
  lines: ReconLine[];
  totals: {
    lines: number; matched: number; notFound: number; needsAttention: number;
    brokerProceeds: string; brokerBasis: string; brokerGain: string; ourGainMatched: string;
    /** Sum of gainGap over matched lines. */
    overstatement: string;
  };
  /** Our disposals from the linked source(s) in the tax year that the form doesn't list. */
  unlisted: { transactionId: string; symbol: string; amount: string; date: string; proceeds: string }[];
}

interface Sale { transactionId: string; sourceId: string; symbol: string; amount: Dec; date: string; proceeds: Dec; basis: Dec; gain: Dec; term: "short" | "long" }

const TOL_USD = new D(1);
const DAY = 86_400_000;

function salesFrom(events: TaxEvent[], tz: string): Sale[] {
  const by = new Map<string, Sale>();
  for (const e of events) {
    if (e.kind !== "disposal" || (e as DisposalEvent).isFee) continue;
    const key = `${e.transactionId}|${e.symbol.toUpperCase()}`;
    const s = by.get(key);
    if (s) {
      s.amount = s.amount.plus(e.amount); s.proceeds = s.proceeds.plus(e.proceedsUsd); s.basis = s.basis.plus(e.costBasisUsd); s.gain = s.gain.plus(e.gainUsd);
      if (e.term === "long") s.term = "long";
    } else {
      by.set(key, { transactionId: e.transactionId, sourceId: e.sourceId, symbol: e.symbol.toUpperCase(), amount: e.amount, date: calendarDate(e.disposedAt, tz), proceeds: e.proceedsUsd, basis: e.costBasisUsd, gain: e.gainUsd, term: e.term });
    }
  }
  return [...by.values()];
}

const dayDiff = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY;
const usd = (d: Dec) => cents(d).toFixed(2);
/** "$1,234.56" for messages: string formatting of a Decimal, no float math. */
const money = (d: Dec | string) => {
  const [i, f] = cents(new D(d)).abs().toFixed(2).split(".");
  return `$${i!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${f}`;
};

export function reconcile1099Da(lines: Form1099DaLine[], events: TaxEvent[], opts: { timezone: string; sourceIds?: string[] | null; taxYear: number }): ReconResult {
  const all = salesFrom(events, opts.timezone);
  const pool = opts.sourceIds?.length ? all.filter((s) => opts.sourceIds!.includes(s.sourceId)) : all;
  const used = new Set<string>();
  const out: ReconLine[] = [];
  for (const l of [...lines].sort((a, b) => a.dateSold.localeCompare(b.dateSold))) {
    const units = new D(l.units);
    let best: Sale | null = null;
    let bestScore: Dec | null = null;
    for (const s of pool) {
      const k = `${s.transactionId}|${s.symbol}`;
      if (used.has(k) || s.symbol !== l.asset.toUpperCase()) continue;
      const dd = dayDiff(s.date, l.dateSold);
      if (dd > 1) continue;
      const rel = s.amount.minus(units).abs().div(D.max(s.amount, units));
      if (rel.gt(0.005)) continue;
      const score = rel.mul(10).plus(dd);
      if (!bestScore || score.lt(bestScore)) { best = s; bestScore = score; }
    }
    const brokerProceeds = new D(l.proceeds);
    const brokerBasis = l.basis !== null ? new D(l.basis) : null;
    const brokerGain = brokerProceeds.minus(brokerBasis ?? 0);
    if (!best) {
      out.push({ line: l, status: "not_found", message: "We couldn't find this sale in your records. Add that exchange's CSV, or check the date and units.", ours: null, brokerGain: usd(brokerGain), gainGap: null, reporting: null });
      continue;
    }
    used.add(`${best.transactionId}|${best.symbol}`);
    const ours = { transactionId: best.transactionId, proceeds: usd(best.proceeds), basis: usd(best.basis), gain: usd(best.gain), term: best.term };
    const proceedsGap = cents(best.proceeds).minus(cents(brokerProceeds));
    const basisMissing = brokerBasis === null || (brokerBasis.isZero() && best.basis.gt(0));
    const reported = l.basisReportedToIrs ?? (brokerBasis !== null && !brokerBasis.isZero());
    const reporting: Reporting1099 = reported && !basisMissing ? "basis_reported" : "basis_not_reported";
    let status: LineStatus = "matched";
    let message = "Matches your records.";
    if (proceedsGap.abs().gt(TOL_USD)) {
      status = "proceeds_differ";
      message = `Proceeds differ by ${money(proceedsGap)}. Brokers usually report proceeds after fees. Check which fees we counted for this sale.`;
    } else if (basisMissing) {
      status = "basis_missing";
      message = `The broker reported no cost basis, so this form alone implies a ${money(brokerGain)} gain. Your records show ${money(ours.basis)} basis and a ${money(ours.gain)} ${best.gain.lt(0) ? "loss" : "gain"}. Report it in box ${best.term === "short" ? "H" : "K"} with your own basis.`;
    } else if (brokerBasis && cents(best.basis).minus(cents(brokerBasis)).abs().gt(TOL_USD)) {
      status = "basis_differs";
      message = `The broker reported ${money(brokerBasis)} basis; your records show ${money(ours.basis)}. If yours is right, the Form 8949 instructions explain how to adjust (code B).`;
    }
    out.push({ line: l, status, message, ours, brokerGain: usd(brokerGain), gainGap: usd(cents(brokerGain).minus(cents(best.gain))), reporting });
  }
  const matched = out.filter((r) => r.ours);
  const sum = (xs: string[]) => xs.reduce((a, x) => a.plus(x), new D(0));
  const unlisted = pool
    .filter((s) => !used.has(`${s.transactionId}|${s.symbol}`) && Number(s.date.slice(0, 4)) === opts.taxYear && opts.sourceIds?.length)
    .map((s) => ({ transactionId: s.transactionId, symbol: s.symbol, amount: s.amount.toFixed(), date: s.date, proceeds: usd(s.proceeds) }));
  return {
    lines: out,
    totals: {
      lines: out.length, matched: matched.length, notFound: out.length - matched.length,
      needsAttention: out.filter((r) => r.status !== "matched").length,
      brokerProceeds: usd(sum(lines.map((l) => l.proceeds))),
      brokerBasis: usd(sum(lines.map((l) => l.basis ?? "0"))),
      brokerGain: usd(sum(out.map((r) => r.brokerGain))),
      ourGainMatched: usd(sum(matched.map((r) => r.ours!.gain))),
      overstatement: usd(sum(matched.map((r) => r.gainGap!))),
    },
    unlisted,
  };
}
