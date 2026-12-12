/**
 * Kraken ledger export (History > Export > Ledgers). Columns:
 *   txid, refid, time, type, subtype, aclass, asset, wallet, amount, fee, balance
 * A trade is two rows sharing a refid (one negative, one positive). Kraken uses its own asset codes
 * (XXBT, XETH, ZUSD) and suffixes staked balances (.S, .M, .F, .B, .P).
 */
import { D } from "@/lib/util/decimal";
import type { GenericRow } from "../types";
import { abs, bump, conversion, isZero, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

const CODES: Record<string, string> = {
  XXBT: "BTC", XBT: "BTC", XETH: "ETH", XLTC: "LTC", XXRP: "XRP", XXLM: "XLM", XXDG: "DOGE", XDG: "DOGE", XZEC: "ZEC",
  XXMR: "XMR", XETC: "ETC", XREP: "REP", XMLN: "MLN", ZUSD: "USD", ZEUR: "EUR", ZGBP: "GBP", ZCAD: "CAD", ZJPY: "JPY", ZAUD: "AUD", ETH2: "ETH",
};

export function krakenAsset(code: string): string {
  const base = code.trim().toUpperCase().replace(/\.(S|M|F|B|P)$/, "");
  return CODES[base] ?? base;
}

export function parseKraken(text: string): ParseResult {
  const t = readTable(text, ["refid", "time", "type", "asset", "amount"], "Kraken ledger");
  const skipped: Record<string, number> = {};
  type L = { line: number; time: string; type: string; subtype: string; asset: string; amount: string; fee: string };
  const groups = new Map<string, L[]>();
  t.rows.forEach((r, i) => {
    const amount = num(r.amount);
    if (!amount) return;
    const l: L = {
      line: t.firstLine + i, time: mustDate(r.time, t.firstLine + i), type: (r.type ?? "").trim().toLowerCase(),
      subtype: (r.subtype ?? "").trim().toLowerCase(), asset: krakenAsset(r.asset ?? ""), amount, fee: num(r.fee) ?? "0",
    };
    const key = pick(r, ["refid"]) ?? `line${l.line}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(l);
  });

  const out: GenericRow[] = [];
  const feeOf = (ls: L[]) => ls.find((l) => !isZero(l.fee));
  for (const ls of groups.values()) {
    const first = ls[0]!;
    const type = first.type;
    const feeRow = feeOf(ls);
    const fee = feeRow ? { feeAsset: feeRow.asset, feeAmount: abs(feeRow.fee) } : {};
    if (["trade", "spend", "receive"].includes(type) && ls.length >= 2) {
      const gave = ls.find((l) => new D(l.amount).lt(0));
      const got = ls.find((l) => new D(l.amount).gt(0));
      if (!gave || !got) { bump(skipped, `${type} (unpaired)`); continue; }
      const r = conversion(out.length, first.time, { asset: gave.asset, amount: abs(gave.amount) }, { asset: got.asset, amount: got.amount }, fee);
      if (r) out.push(r); else bump(skipped, "fiat conversion");
      continue;
    }
    for (const l of ls) {
      const crypto = !["USD", "EUR", "GBP", "CAD", "JPY", "AUD", "CHF"].includes(l.asset);
      if (!crypto) { bump(skipped, `${l.type} (cash)`); continue; }
      const neg = new D(l.amount).lt(0);
      const lf = !isZero(l.fee) ? { feeAsset: l.asset, feeAmount: abs(l.fee) } : {};
      if (l.type === "deposit" && !neg) out.push(row(out.length, { timestamp: l.time, type: "deposit", asset: l.asset, amount: l.amount, ...lf }));
      else if (l.type === "withdrawal" && neg) out.push(row(out.length, { timestamp: l.time, type: "withdrawal", asset: l.asset, amount: l.amount, ...lf }));
      else if ((l.type === "staking" || (l.type === "earn" && l.subtype === "reward")) && !neg)
        out.push(row(out.length, { timestamp: l.time, type: "income", asset: l.asset, amount: l.amount, subtype: "staking", note: "Kraken staking reward", ...lf }));
      else bump(skipped, l.subtype ? `${l.type} / ${l.subtype}` : l.type);
    }
  }
  out.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  out.forEach((r, i) => (r.index = i));
  return { rows: out, skipped };
}
