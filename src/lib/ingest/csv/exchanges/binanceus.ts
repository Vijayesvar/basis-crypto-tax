/**
 * Binance.US transaction history export (Wallet > Transaction History > Generate). Columns include:
 *   Time, Category, Operation, Primary_Asset, Realized_Amount_For_Primary_Asset, Base_Asset, Realized_Amount_For_Base_Asset,
 *   Quote_Asset, Realized_Amount_For_Quote_Asset, Fee_Asset, Realized_Amount_For_Fee_Asset, Additional_Note
 */
import type { GenericRow } from "../types";
import { abs, bump, conversion, FIAT, isZero, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

export function parseBinanceUs(text: string): ParseResult {
  const t = readTable(text, ["time", "category", "operation"], "Binance.US");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const cat = (r.category ?? "").trim().toLowerCase();
    const op = (r.operation ?? "").trim().toLowerCase();
    const ts = mustDate(r.time, line);
    const feeAsset = (r.feeasset ?? "").trim().toUpperCase();
    const feeAmount = num(r.realizedamountforfeeasset);
    const fee = feeAsset && !isZero(feeAmount) ? { feeAsset, feeAmount: abs(feeAmount!) } : {};
    const note = pick(r, ["additionalnote"]) ?? null;
    const base = (r.baseasset ?? "").trim().toUpperCase();
    const baseAmt = num(r.realizedamountforbaseasset);
    const quote = (r.quoteasset ?? "").trim().toUpperCase();
    const quoteAmt = num(r.realizedamountforquoteasset);
    const prim = (r.primaryasset ?? "").trim().toUpperCase();
    const primAmt = num(r.realizedamountforprimaryasset);

    if (base && quote && baseAmt && quoteAmt && /buy|sell/.test(op)) {
      const buying = op.includes("buy");
      const c = buying
        ? conversion(out.length, ts, { asset: quote, amount: abs(quoteAmt) }, { asset: base, amount: abs(baseAmt) }, { ...fee, note })
        : conversion(out.length, ts, { asset: base, amount: abs(baseAmt) }, { asset: quote, amount: abs(quoteAmt) }, { ...fee, note });
      if (c) out.push(c); else bump(skipped, `${cat} / ${op}`);
      return;
    }
    if (!prim || !primAmt || FIAT.has(prim)) { bump(skipped, `${cat || "blank"}${op ? ` / ${op}` : ""}`); return; }
    if (cat.includes("deposit")) out.push(row(out.length, { timestamp: ts, type: "deposit", asset: prim, amount: primAmt, note, ...fee }));
    else if (cat.includes("withdraw")) out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset: prim, amount: primAmt, note, ...fee }));
    else if (/staking|reward|distribution|airdrop|referral|interest/.test(`${cat} ${op}`))
      out.push(row(out.length, { timestamp: ts, type: "income", asset: prim, amount: primAmt, note: note ?? `${r.category} ${r.operation}`.trim(), subtype: /staking/.test(`${cat} ${op}`) ? "staking" : null }));
    else bump(skipped, `${cat} / ${op}`);
  });
  return { rows: out, skipped };
}
