import Papa from "papaparse";
import { D } from "@/lib/util/decimal";
import { CsvFormatError, cleanAmount, normKey, type GenericRow, type GenericType } from "./types";

const TYPES: GenericType[] = ["buy", "sell", "trade", "deposit", "withdrawal", "income"];

export function parseGenericCsv(text: string): GenericRow[] {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true, transformHeader: normKey });
  const fields = parsed.meta.fields ?? [];
  const required = ["timestamputc", "type", "asset", "amount"];
  const missing = required.filter((r) => !fields.includes(r));
  if (missing.length) {
    throw new CsvFormatError(`This doesn't look like the generic template. Missing columns: ${missing.join(", ")}. Found: ${fields.join(", ") || "none"}.`);
  }
  return parsed.data.map((r, i) => {
    const type = String(r.type ?? "").trim().toLowerCase() as GenericType;
    if (!TYPES.includes(type)) throw new CsvFormatError(`Row ${i + 2}: type "${r.type}" must be one of ${TYPES.join(", ")}.`);
    const ts = new Date(String(r.timestamputc).trim());
    if (Number.isNaN(ts.getTime())) throw new CsvFormatError(`Row ${i + 2}: can't read the timestamp "${r.timestamputc}". Use ISO format like 2025-02-03T14:22:00Z.`);
    const amount = cleanAmount(r.amount);
    if (!amount || new D(amount).lte(0)) throw new CsvFormatError(`Row ${i + 2}: amount must be a positive number.`);
    const note = r.note?.trim() || null;
    return {
      index: i,
      timestamp: ts.toISOString(),
      type,
      asset: String(r.asset).trim().toUpperCase(),
      amount,
      quoteAsset: r.quoteasset?.trim().toUpperCase() || null,
      quoteAmount: cleanAmount(r.quoteamount),
      feeAsset: r.feeasset?.trim().toUpperCase() || null,
      feeAmount: cleanAmount(r.feeamount),
      txHash: r.txhash?.trim().toLowerCase() || null,
      note,
      subtype: type === "income" && note && /stak/i.test(note) ? "staking" : null,
      counterparty: null,
    };
  });
}
