/**
 * Cash App activity export (Activity > Statements > Export CSV). Columns:
 *   Transaction ID, Date, Transaction Type, Currency, Amount, Fee, Net Amount, Asset Type, Asset Price, Asset Amount,
 *   Status, Notes, Name of sender/receiver, Account
 * Only bitcoin rows matter here. Dates carry a US time zone abbreviation (e.g. "2025-02-03 09:22:00 EST").
 */
import type { GenericRow } from "../types";
import { abs, bump, isZero, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

export function parseCashApp(text: string): ParseResult {
  const t = readTable(text, ["transactionid", "date", "transactiontype", "assettype", "assetamount"], "Cash App");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const type = (r.transactiontype ?? "").trim().toLowerCase();
    const asset = (r.assettype ?? "").trim().toUpperCase();
    const status = (r.status ?? "").trim().toUpperCase();
    if (asset !== "BTC" || !/bitcoin|lightning/.test(type)) { bump(skipped, "cash payment or non-bitcoin row"); return; }
    if (status && !["COMPLETE", "COMPLETED"].includes(status)) { bump(skipped, `${type} (${status.toLowerCase()})`); return; }
    const qty = num(r.assetamount);
    if (isZero(qty)) { bump(skipped, type); return; }
    const ts = mustDate(r.date, line);
    const usd = num(r.amount);
    const fee = num(r.fee);
    const feeF = !isZero(fee) ? { feeAsset: "USD", feeAmount: abs(fee!) } : {};
    const note = pick(r, ["notes"]) ?? null;
    if (/buy/.test(type)) out.push(row(out.length, { timestamp: ts, type: "buy", asset, amount: qty!, quoteAsset: "USD", quoteAmount: usd ? abs(usd) : null, ...feeF, note }));
    else if (/sale|sell/.test(type)) out.push(row(out.length, { timestamp: ts, type: "sell", asset, amount: qty!, quoteAsset: "USD", quoteAmount: usd ? abs(usd) : null, ...feeF, note }));
    else if (/withdraw|send/.test(type)) out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset, amount: qty!, note }));
    else if (/deposit|receive/.test(type)) out.push(row(out.length, { timestamp: ts, type: "deposit", asset, amount: qty!, note }));
    else if (/boost|reward|bonus/.test(type)) out.push(row(out.length, { timestamp: ts, type: "income", asset, amount: qty!, note: note ?? r.transactiontype ?? null }));
    else bump(skipped, type);
  });
  return { rows: out, skipped };
}
