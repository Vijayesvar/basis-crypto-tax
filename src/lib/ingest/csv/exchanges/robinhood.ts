/**
 * Robinhood crypto history. Robinhood has shipped a few export layouts over time, so this parser reads columns by
 * alias rather than by position:
 *   date:     Activity Date | Date | Time Entered | Created At | Timestamp
 *   side:     Trans Code | Side | Transaction Type | Type
 *   asset:    Instrument | Symbol | Asset | Currency Code | Currency
 *   quantity: Quantity | Asset Quantity | Crypto Quantity
 *   usd:      Amount | Notional | Total | USD Amount | Value
 * Rows with an asset that isn't crypto (stock trades in the same activity report) are skipped.
 */
import { CsvFormatError, normKey, type GenericRow } from "../types";
import { abs, bump, isZero, mustDate, num, pick, row, type ParseResult } from "../table";
import Papa from "papaparse";

const DATE = ["activitydate", "date", "timeentered", "createdat", "timestamp", "datetime"];
const SIDE = ["transcode", "side", "transactiontype", "type"];
const ASSET = ["instrument", "symbol", "asset", "currencycode", "currency", "cryptocurrency"];
const QTY = ["quantity", "assetquantity", "cryptoquantity", "assetamount"];
const USD = ["amount", "notional", "total", "usdamount", "value", "netamount"];
const FEE = ["fee", "fees"];

/** Common crypto tickers Robinhood lists. Anything else in an activity report is treated as a stock and skipped. */
const CRYPTO = new Set(["BTC", "ETH", "SOL", "DOGE", "LTC", "BCH", "ETC", "SHIB", "AVAX", "LINK", "UNI", "XLM", "AAVE", "COMP", "USDC", "XTZ", "MATIC", "POL", "ADA", "XRP", "PEPE", "BONK", "WIF", "ARB", "OP", "BNB", "SUI", "TRUMP", "HBAR", "ONDO", "PNUT", "POPCAT", "MEW", "ZRO"]);

export function parseRobinhood(text: string): ParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, "").trim(), { header: true, skipEmptyLines: "greedy", transformHeader: normKey });
  const fields = parsed.meta.fields ?? [];
  const has = (keys: string[]) => keys.some((k) => fields.includes(k));
  const missing = [["date", DATE], ["side", SIDE], ["asset", ASSET], ["quantity", QTY]].filter(([, k]) => !has(k as string[])).map(([n]) => n);
  if (missing.length) throw new CsvFormatError(`This doesn't look like a Robinhood crypto export. Couldn't find columns for: ${missing.join(", ")}. Found: ${fields.join(", ") || "nothing"}.`);
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  parsed.data.forEach((r, i) => {
    const line = i + 2;
    const side = (pick(r, SIDE) ?? "").toLowerCase();
    const asset = (pick(r, ASSET) ?? "").toUpperCase().replace(/-USD$|USD$/, "");
    if (!CRYPTO.has(asset)) { bump(skipped, asset ? `non-crypto or unknown asset (${asset})` : "blank"); return; }
    const qty = num(pick(r, QTY));
    if (isZero(qty)) { bump(skipped, side || "blank"); return; }
    const ts = mustDate(pick(r, DATE), line);
    const usd = num(pick(r, USD));
    const fee = num(pick(r, FEE));
    const feeF = !isZero(fee) ? { feeAsset: "USD", feeAmount: abs(fee!) } : {};
    const quote = usd && !isZero(usd) ? { quoteAsset: "USD", quoteAmount: abs(usd) } : {};
    if (/^(buy|bto|market buy|limit buy|recurring buy)/.test(side)) out.push(row(out.length, { timestamp: ts, type: "buy", asset, amount: qty!, ...quote, ...feeF }));
    else if (/^(sell|stc|market sell|limit sell)/.test(side)) out.push(row(out.length, { timestamp: ts, type: "sell", asset, amount: qty!, ...quote, ...feeF }));
    else if (/send|withdraw|transfer out/.test(side)) out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset, amount: qty! }));
    else if (/receive|deposit|transfer in/.test(side)) out.push(row(out.length, { timestamp: ts, type: "deposit", asset, amount: qty! }));
    else if (/reward|staking|interest|airdrop|bonus/.test(side)) out.push(row(out.length, { timestamp: ts, type: "income", asset, amount: qty!, subtype: /stak/.test(side) ? "staking" : null, note: side }));
    else bump(skipped, side || "blank");
  });
  return { rows: out, skipped };
}
