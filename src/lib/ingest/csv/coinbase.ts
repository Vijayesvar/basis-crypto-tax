/**
 * Coinbase "transaction history" CSV export. The preamble and column names have changed over time,
 * so we find the header row by known column names and normalize them case-insensitively.
 */
import Papa from "papaparse";
import { D } from "@/lib/util/decimal";
import { CsvFormatError, cleanAmount, normKey, type GenericRow, type GenericType } from "./types";
import { ADDRESS_AT_END, bump, type ParseResult } from "./table";

const ALIASES: Record<string, string[]> = {
  timestamp: ["timestamp", "date", "time", "datetime"],
  type: ["transactiontype", "type"],
  asset: ["asset", "currency"],
  quantity: ["quantitytransacted", "quantity", "amount"],
  priceCurrency: ["pricecurrency", "spotpricecurrency"],
  price: ["priceattransaction", "spotpriceattransaction"],
  subtotal: ["subtotal"],
  total: ["totalinclusiveoffeesandorspread", "totalinclusiveoffees", "total"],
  fees: ["feesandorspread", "fees", "fee"],
  notes: ["notes", "note", "description"],
  id: ["id", "transactionid"],
};

const TYPE_MAP: Record<string, GenericType | "skip"> = {
  buy: "buy", advancedtradebuy: "buy", sell: "sell", advancedtradesell: "sell", convert: "trade",
  send: "withdrawal", withdrawal: "withdrawal", receive: "deposit", deposit: "deposit",
  rewardsincome: "income", stakingincome: "income", learningreward: "income", inflationreward: "income", coinbaseearn: "income",
};

function findHeaderLine(lines: string[]): number {
  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const cols = (lines[i] ?? "").split(",").map(normKey);
    if (cols.some((c) => ALIASES.timestamp!.includes(c)) && cols.some((c) => ALIASES.type!.includes(c))) return i;
  }
  return -1;
}

function pick(row: Record<string, string>, field: keyof typeof ALIASES): string | undefined {
  for (const a of ALIASES[field]!) if (row[a] !== undefined && row[a] !== "") return row[a];
  return undefined;
}

/** "Converted 0.5 ETH to 1,000.25 USDC" -> { amount: "1000.25", asset: "USDC" } */
function parseConvertNote(note: string): { amount: string; asset: string } | null {
  const m = note.match(/to\s+([\d,]*\.?\d+)\s+([A-Za-z0-9]+)/i);
  if (!m) return null;
  const amount = cleanAmount(m[1]);
  return amount ? { amount, asset: m[2]!.toUpperCase() } : null;
}

export function parseCoinbaseCsv(text: string): GenericRow[] {
  return parseCoinbase(text).rows;
}

export function parseCoinbase(text: string): ParseResult {
  const skipped: Record<string, number> = {};
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const h = findHeaderLine(lines);
  if (h < 0) {
    const first = (lines.find((l) => l.trim()) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    throw new CsvFormatError(`Couldn't find the Coinbase header row (expected columns like Timestamp, Transaction Type, Asset, Quantity Transacted). Found: ${first.join(", ") || "nothing"}.`);
  }
  const parsed = Papa.parse<Record<string, string>>(lines.slice(h).join("\n"), { header: true, skipEmptyLines: true, transformHeader: normKey });
  const fields = parsed.meta.fields ?? [];
  const need: (keyof typeof ALIASES)[] = ["timestamp", "type", "asset", "quantity"];
  const missing = need.filter((n) => !ALIASES[n]!.some((a) => fields.includes(a)));
  if (missing.length) throw new CsvFormatError(`Couldn't map Coinbase columns: ${missing.join(", ")}. Found: ${fields.join(", ")}.`);

  const out: GenericRow[] = [];
  parsed.data.forEach((r, i) => {
    const rawType = normKey(pick(r, "type") ?? "");
    const type = TYPE_MAP[rawType];
    if (!type || type === "skip") { bump(skipped, pick(r, "type") ?? "blank"); return; }
    const asset = (pick(r, "asset") ?? "").trim().toUpperCase();
    if (!asset || asset === "USD") { bump(skipped, `${pick(r, "type")} (cash)`); return; } // fiat moves don't affect crypto basis
    const qty = cleanAmount(pick(r, "quantity"));
    if (!qty) { bump(skipped, pick(r, "type") ?? "blank"); return; }
    const amount = new D(qty).abs().toFixed();
    const ts = new Date((pick(r, "timestamp") ?? "").replace(" UTC", "Z").replace(" ", "T"));
    if (Number.isNaN(ts.getTime())) throw new CsvFormatError(`Row ${i + 2}: can't read the timestamp "${pick(r, "timestamp")}".`);
    const note = pick(r, "notes")?.trim() ?? null;
    const subtotal = cleanAmount(pick(r, "subtotal"));
    const total = cleanAmount(pick(r, "total"));
    const fees = cleanAmount(pick(r, "fees"));
    const currency = (pick(r, "priceCurrency") ?? "USD").trim().toUpperCase();
    const row: GenericRow = {
      index: out.length, timestamp: ts.toISOString(), type, asset, amount,
      quoteAsset: null, quoteAmount: null, feeAsset: null, feeAmount: null, txHash: null, note,
      subtype: rawType === "stakingincome" ? "staking" : null, counterparty: null,
    };
    if (type === "buy" || type === "sell") {
      row.quoteAsset = currency;
      row.quoteAmount = subtotal ? new D(subtotal).abs().toFixed() : total ? new D(total).abs().toFixed() : null;
      if (fees && !new D(fees).isZero()) {
        row.feeAsset = currency;
        row.feeAmount = new D(fees).abs().toFixed();
      }
    } else if (type === "trade") {
      // Coinbase Convert rows list what was given; the note says what was received.
      const got = note ? parseConvertNote(note) : null;
      if (!got) throw new CsvFormatError(`Row ${i + 2}: a Convert row needs a note like "Converted 0.5 ETH to 1,000 USDC".`);
      row.asset = got.asset;
      row.amount = got.amount;
      row.quoteAsset = asset;
      row.quoteAmount = amount;
    } else if (type === "withdrawal") {
      const m = note?.match(ADDRESS_AT_END);
      row.counterparty = m ? m[1]! : null;
    }
    out.push(row);
  });
  return { rows: out, skipped };
}
