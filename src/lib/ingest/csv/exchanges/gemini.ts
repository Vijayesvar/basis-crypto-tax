/**
 * Gemini transaction history export (Account > Statements & History > Transaction history, CSV).
 * One row per event with a pair of columns per asset, e.g. "USD Amount USD", "Fee (USD) USD", "BTC Amount BTC".
 * Other columns: Date, Time (UTC), Type (Buy, Sell, Credit, Debit), Symbol, Specification, Tx Hash, Withdrawal Destination.
 */
import { D } from "@/lib/util/decimal";
import { CsvFormatError, type GenericRow } from "../types";
import { abs, bump, conversion, FIAT, isZero, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

export function parseGemini(text: string): ParseResult {
  const t = readTable(text, ["date", "type", "symbol"], "Gemini");
  // Asset columns: "BTC Amount BTC" -> normalized "btcamountbtc"; fees: "Fee (BTC) BTC" -> "feebtcbtc"
  const assets: { asset: string; amt: string; fee: string | null }[] = [];
  t.headers.forEach((h) => {
    const m = h.match(/^([A-Za-z0-9]+) Amount \1$/i);
    if (!m) return;
    const a = m[1]!.toUpperCase();
    const feeKey = `fee${a.toLowerCase()}${a.toLowerCase()}`;
    assets.push({ asset: a, amt: `${a.toLowerCase()}amount${a.toLowerCase()}`, fee: t.fields.includes(feeKey) ? feeKey : null });
  });
  if (!assets.length) throw new CsvFormatError("This Gemini file has no per-asset columns like \"BTC Amount BTC\". Export the transaction history, not a trade summary.");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const time = pick(r, ["timeutc", "time"]) ?? "";
    const ts = mustDate(`${r.date ?? ""} ${time}`.trim(), line);
    const type = (r.type ?? "").trim().toLowerCase();
    const spec = (r.specification ?? "").trim();
    const legs = assets.map((a) => ({ asset: a.asset, amount: num(r[a.amt]), fee: a.fee ? num(r[a.fee]) : null })).filter((l) => !isZero(l.amount));
    const feeLeg = assets.map((a) => ({ asset: a.asset, fee: a.fee ? num(r[a.fee]) : null })).find((l) => !isZero(l.fee));
    const fee = feeLeg ? { feeAsset: feeLeg.asset, feeAmount: abs(feeLeg.fee!) } : {};
    const txHash = pick(r, ["txhash"])?.toLowerCase() ?? null;
    const dest = pick(r, ["withdrawaldestination"]) ?? null;
    if ((type === "buy" || type === "sell") && legs.length >= 2) {
      const gave = legs.find((l) => new D(l.amount!).lt(0));
      const got = legs.find((l) => new D(l.amount!).gt(0));
      if (!gave || !got) { bump(skipped, type); return; }
      const c = conversion(out.length, ts, { asset: gave.asset, amount: abs(gave.amount!) }, { asset: got.asset, amount: got.amount! }, { ...fee, note: spec || null });
      if (c) out.push(c); else bump(skipped, type);
      return;
    }
    const leg = legs[0];
    if (!leg || legs.length !== 1 || FIAT.has(leg.asset)) { bump(skipped, `${type || "blank"}${leg && FIAT.has(leg.asset) ? " (cash)" : ""}`); return; }
    const income = /interest|reward|staking|earn payout|airdrop/i.test(spec) && !/redemption|transfer|deposit to earn/i.test(spec);
    const internal = /earn (redemption|transfer)|deposit to earn|staking (deposit|withdrawal)/i.test(spec);
    if (internal) { bump(skipped, spec); return; }
    if (type === "credit" && income) out.push(row(out.length, { timestamp: ts, type: "income", asset: leg.asset, amount: leg.amount!, note: spec, subtype: /stak/i.test(spec) ? "staking" : null }));
    else if (type === "credit") out.push(row(out.length, { timestamp: ts, type: "deposit", asset: leg.asset, amount: leg.amount!, txHash, note: spec || null }));
    else if (type === "debit") out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset: leg.asset, amount: leg.amount!, txHash, note: spec || null, counterparty: dest, ...fee }));
    else bump(skipped, type || "blank");
  });
  return { rows: out, skipped };
}
