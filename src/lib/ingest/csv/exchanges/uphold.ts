/**
 * Uphold transaction export (Activity > Export). Columns:
 *   Date, Destination, Destination Amount, Destination Currency, Fee Amount, Fee Currency, Id, Origin, Origin Amount,
 *   Origin Currency, Status, Type (in, out, transfer)
 */
import type { GenericRow } from "../types";
import { abs, bump, conversion, FIAT, isZero, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

export function parseUphold(text: string): ParseResult {
  const t = readTable(text, ["date", "destinationamount", "destinationcurrency", "originamount", "origincurrency", "type"], "Uphold");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const type = (r.type ?? "").trim().toLowerCase();
    const status = (r.status ?? "completed").trim().toLowerCase();
    if (status && status !== "completed") { bump(skipped, `${type} (${status})`); return; }
    const ts = mustDate(r.date, line);
    const oc = (r.origincurrency ?? "").trim().toUpperCase();
    const oa = num(r.originamount);
    const dc = (r.destinationcurrency ?? "").trim().toUpperCase();
    const da = num(r.destinationamount);
    const fee = num(r.feeamount);
    const feeCur = (pick(r, ["feecurrency"]) ?? "").toUpperCase();
    const feeF = !isZero(fee) && feeCur ? { feeAsset: feeCur, feeAmount: abs(fee!) } : {};
    if (isZero(oa) && isZero(da)) { bump(skipped, type || "blank"); return; }
    if (oc && dc && oc !== dc && oa && da) {
      const c = conversion(out.length, ts, { asset: oc, amount: abs(oa) }, { asset: dc, amount: abs(da) }, feeF);
      if (c) out.push(c); else bump(skipped, `${type} (cash)`);
      return;
    }
    const asset = dc || oc;
    if (FIAT.has(asset)) { bump(skipped, `${type} (cash)`); return; }
    if (type === "in") out.push(row(out.length, { timestamp: ts, type: "deposit", asset, amount: da ?? oa!, ...feeF }));
    else if (type === "out") out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset, amount: da ?? oa!, ...feeF }));
    else bump(skipped, `${type} (between your own Uphold accounts)`);
  });
  return { rows: out, skipped };
}
