/**
 * Shared helpers for exchange CSV parsers: find the header row (exports often start with a preamble),
 * read rows keyed by normalized column names, and read the loose number and date formats exchanges use.
 */
import Papa from "papaparse";
import { D } from "@/lib/util/decimal";
import { CsvFormatError, normKey, type GenericRow } from "./types";

export interface ParseResult {
  rows: GenericRow[];
  /** Row kinds we recognized as not affecting crypto basis or couldn't use, with counts. Shown to the user. */
  skipped: Record<string, number>;
}

export interface Table {
  /** Normalized header keys, in file order. */
  fields: string[];
  /** Original header text, same order as fields. */
  headers: string[];
  rows: Record<string, string>[];
  /** 1-based line number of the first data row in the original file. */
  firstLine: number;
}

/** First non-empty line split into normalized column keys, for format detection. */
export function headerKeys(text: string, scan = 30): string[][] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).slice(0, scan);
  return lines.map((l) => (Papa.parse<string[]>(l).data[0] ?? []).map((c) => normKey(String(c))));
}

/** Parse a CSV whose header row is the first line (within `scan` lines) that contains every `required` key. */
export function readTable(text: string, required: string[], exchange: string, scan = 30): Table {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let h = -1;
  for (let i = 0; i < Math.min(lines.length, scan); i++) {
    const cols = (Papa.parse<string[]>(lines[i] ?? "").data[0] ?? []).map((c) => normKey(String(c)));
    if (required.every((r) => cols.includes(r))) { h = i; break; }
  }
  if (h < 0) {
    const first = (lines.find((l) => l.trim()) ?? "").slice(0, 200);
    throw new CsvFormatError(`This doesn't look like a ${exchange} export. We look for a header row with ${required.join(", ")}. The file starts with: ${first || "nothing"}.`);
  }
  const headers: string[] = [];
  const parsed = Papa.parse<Record<string, string>>(lines.slice(h).join("\n"), {
    header: true, skipEmptyLines: "greedy",
    transformHeader: (raw) => { headers.push(raw.trim()); return normKey(raw); },
  });
  return { fields: parsed.meta.fields ?? [], headers, rows: parsed.data, firstLine: h + 2 };
}

export function pick(row: Record<string, string>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && String(v).trim() !== "") return String(v).trim();
  }
  return undefined;
}

/**
 * Read an amount like "$1,234.50", "(0.5 BTC)", "-0.5", "0.5 BTC", "1.2e-5". Returns a signed decimal string or null.
 * Parentheses mean negative. A trailing or leading currency code is ignored.
 */
export function num(v: string | undefined | null): string | null {
  if (v === undefined || v === null) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/^[A-Za-z]{2,6}\s+(?=[-+$\d.])/, "").replace(/\s+[A-Za-z][A-Za-z0-9]{1,9}$/, "");
  s = s.replace(/[$,\s]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s === "" || s === "-") return null;
  if (!/^-?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  const d = new D(s);
  return (neg ? d.neg() : d).toFixed();
}

/** Currency code inside a value like "0.5 BTC" or "USD 100". */
export function unitOf(v: string | undefined): string | null {
  if (!v) return null;
  const m = v.trim().match(/\s([A-Za-z][A-Za-z0-9]{1,9})\)?$/) ?? v.trim().match(/^\(?([A-Za-z]{2,6})\s/);
  return m ? m[1]!.toUpperCase() : null;
}

export const abs = (s: string) => new D(s).abs().toFixed();
export const isZero = (s: string | null) => !s || new D(s).isZero();

const TZ: Record<string, string> = {
  UTC: "+00:00", GMT: "+00:00", Z: "+00:00",
  EST: "-05:00", EDT: "-04:00", CST: "-06:00", CDT: "-05:00", MST: "-07:00", MDT: "-06:00", PST: "-08:00", PDT: "-07:00",
};
const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", sept: "09", oct: "10", nov: "11", dec: "12" };

/**
 * Exchange timestamps come in many shapes. We accept:
 *  ISO 8601, "2025-02-03 14:22:00" (UTC unless a zone follows), "2025-02-03 14:22:00 EST",
 *  "02/03/2025 14:22:00", "Feb. 03, 2025, 02:22 PM", and JS Date strings like "Mon Feb 03 2025 14:22:00 GMT+0000".
 * Times without a zone are read as UTC. Returns null when unreadable.
 */
export function parseDate(v: string | undefined | null): Date | null {
  if (!v) return null;
  let s = String(v).trim().replace(/\s+/g, " ");
  if (!s) return null;
  // Trailing zone abbreviation
  let offset = "+00:00";
  const z = s.match(/\s(UTC|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT)$/i);
  if (z) { offset = TZ[z[1]!.toUpperCase()]!; s = s.slice(0, -z[0].length); }
  // "Feb. 03, 2025, 02:22 PM"
  const mon = s.match(/^([A-Za-z]{3,4})\.? (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?(AM|PM)?$/i);
  if (mon && MONTHS[mon[1]!.toLowerCase()]) {
    let hh = Number(mon[4]);
    if (mon[7]) { const pm = mon[7].toUpperCase() === "PM"; if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return finish(`${mon[3]}-${MONTHS[mon[1]!.toLowerCase()]}-${mon[2]!.padStart(2, "0")}T${String(hh).padStart(2, "0")}:${mon[5]}:${mon[6] ?? "00"}${offset}`);
  }
  // "02/03/2025 14:22:00" or "2/3/2025 2:22 PM" (US month/day order)
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)? ?(AM|PM)?)?$/i);
  if (us) {
    let hh = Number(us[4] ?? 0);
    if (us[7]) { const pm = us[7].toUpperCase() === "PM"; if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return finish(`${us[3]}-${us[1]!.padStart(2, "0")}-${us[2]!.padStart(2, "0")}T${String(hh).padStart(2, "0")}:${us[5] ?? "00"}:${us[6] ?? "00"}${offset}`);
  }
  // "2025-02-03 14:22:00(.123)" or "2025-02-03"
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?$/);
  if (iso) {
    const time = iso[2] ? (iso[2].length <= 5 ? `${iso[2].padStart(5, "0")}:00` : iso[2].padStart(8, "0")) : "00:00:00";
    const off = iso[3] ? (iso[3] === "Z" ? "+00:00" : iso[3].includes(":") ? iso[3] : `${iso[3].slice(0, 3)}:${iso[3].slice(3)}`) : offset;
    return finish(`${iso[1]}T${time}${off}`);
  }
  return finish(s);
}

function finish(s: string): Date | null {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function mustDate(v: string | undefined, line: number): string {
  const d = parseDate(v);
  if (!d) throw new CsvFormatError(`Line ${line}: can't read the date "${v ?? ""}".`);
  return d.toISOString();
}

export const FIAT = new Set(["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF"]);

/** Build a GenericRow with the boring fields defaulted. */
export function row(index: number, r: Partial<GenericRow> & Pick<GenericRow, "timestamp" | "type" | "asset" | "amount">): GenericRow {
  return {
    index, quoteAsset: null, quoteAmount: null, feeAsset: null, feeAmount: null, txHash: null, note: null, subtype: null, counterparty: null,
    ...r, asset: r.asset.toUpperCase(), amount: abs(r.amount),
  };
}

export function bump(skipped: Record<string, number>, kind: string) {
  const k = kind.trim() || "blank";
  skipped[k] = (skipped[k] ?? 0) + 1;
}

/**
 * Turn two legs of a conversion into a GenericRow: fiat out = buy, fiat in = sell, otherwise a trade.
 * `gave` and `got` amounts are positive.
 */
export function conversion(index: number, timestamp: string, gave: { asset: string; amount: string }, got: { asset: string; amount: string }, extra: Partial<GenericRow> = {}): GenericRow | null {
  const ga = gave.asset.toUpperCase(), gt = got.asset.toUpperCase();
  if (ga === gt) return null;
  if (FIAT.has(ga) && FIAT.has(gt)) return null;
  if (FIAT.has(ga)) return row(index, { timestamp, type: "buy", asset: gt, amount: got.amount, quoteAsset: ga, quoteAmount: abs(gave.amount), ...extra });
  if (FIAT.has(gt)) return row(index, { timestamp, type: "sell", asset: ga, amount: gave.amount, quoteAsset: gt, quoteAmount: abs(got.amount), ...extra });
  return row(index, { timestamp, type: "trade", asset: gt, amount: got.amount, quoteAsset: ga, quoteAmount: abs(gave.amount), ...extra });
}

/** Crypto withdrawal destination: an EVM, Bitcoin or Solana address at the end of a note. */
export const ADDRESS_AT_END = /(0x[a-fA-F0-9]{40}|bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34}|[1-9A-HJ-NP-Za-km-z]{32,44})\s*$/;
