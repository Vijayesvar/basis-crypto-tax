/**
 * Bitstamp transaction export. Two layouts are read:
 *  Classic: Type, Datetime, Account, Amount ("0.5 BTC"), Value ("10000.00 USD"), Rate, Fee ("25.00 USD"), Sub Type (Buy/Sell)
 *  Newer:   ID, Account, Type, Subtype, Datetime, Amount, Amount currency, Value, Value currency, Rate, Rate currency,
 *           Fee, Fee currency, Order ID
 */
import type { GenericRow } from "../types";
import { abs, bump, conversion, FIAT, isZero, mustDate, num, pick, readTable, row, unitOf, type ParseResult } from "../table";

export function parseBitstamp(text: string): ParseResult {
  const t = readTable(text, ["type", "datetime", "amount"], "Bitstamp");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const type = (r.type ?? "").trim().toLowerCase();
    const sub = (pick(r, ["subtype"]) ?? "").toLowerCase();
    const ts = mustDate(r.datetime, line);
    const amount = num(r.amount);
    const amountCur = (pick(r, ["amountcurrency"]) ?? unitOf(r.amount) ?? "").toUpperCase();
    const value = num(r.value);
    const valueCur = (pick(r, ["valuecurrency"]) ?? unitOf(r.value) ?? "").toUpperCase();
    const fee = num(r.fee);
    const feeCur = (pick(r, ["feecurrency"]) ?? unitOf(r.fee) ?? valueCur).toUpperCase();
    const feeF = !isZero(fee) && feeCur ? { feeAsset: feeCur, feeAmount: abs(fee!) } : {};
    if (isZero(amount) || !amountCur) { bump(skipped, type || "blank"); return; }
    if (/market|trade|limit|instant/.test(type) && /buy|sell/.test(sub) && value && valueCur) {
      const c = sub === "buy"
        ? conversion(out.length, ts, { asset: valueCur, amount: abs(value) }, { asset: amountCur, amount: abs(amount!) }, feeF)
        : conversion(out.length, ts, { asset: amountCur, amount: abs(amount!) }, { asset: valueCur, amount: abs(value) }, feeF);
      if (c) out.push(c); else bump(skipped, `${type} / ${sub}`);
      return;
    }
    if (FIAT.has(amountCur)) { bump(skipped, `${type} (cash)`); return; }
    if (type === "deposit") out.push(row(out.length, { timestamp: ts, type: "deposit", asset: amountCur, amount: amount!, ...feeF }));
    else if (type === "withdrawal") out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset: amountCur, amount: amount!, ...feeF }));
    else if (/staking reward|reward|earn/.test(type)) out.push(row(out.length, { timestamp: ts, type: "income", asset: amountCur, amount: amount!, subtype: /stak/.test(type) ? "staking" : null, note: r.type ?? null }));
    else bump(skipped, type || "blank");
  });
  return { rows: out, skipped };
}
