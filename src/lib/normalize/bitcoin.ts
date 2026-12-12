/**
 * Bitcoin is UTXO-based: a transaction spends whole outputs and sends change back. For each transaction we net,
 * per own address, what it received in outputs minus what it spent in inputs. When every input is ours, we paid the
 * fee, and it is split out of the sender's outflow so the movement shows what actually left.
 * Change sent to an address the user hasn't added looks like an outflow; the questions step asks about it.
 */
import { D, type Dec } from "@/lib/util/decimal";
import type { BtcTxPayload, RawRow } from "@/lib/providers/types";
import { ownKey, type NormMovement, type NormTx, type OwnMap } from "./types";

const SATS = new D(100_000_000);
const btc = (sats: Dec) => sats.div(SATS).toFixed();

export function normalizeBitcoin(rows: RawRow[], own: OwnMap): NormTx[] {
  const seen = new Map<string, BtcTxPayload>();
  for (const r of rows) seen.set(r.txHash, r.payload as unknown as BtcTxPayload);
  const ownOf = (a: string | null) => (a ? own.get(ownKey("bitcoin", a)) : undefined);
  const out: NormTx[] = [];
  for (const p of seen.values()) {
    const net = new Map<string, Dec>();
    const add = (sid: string, v: Dec) => net.set(sid, (net.get(sid) ?? new D(0)).plus(v));
    for (const i of p.vin) { const s = ownOf(i.a); if (s) add(s, new D(i.v).neg()); }
    for (const o of p.vout) { const s = ownOf(o.a); if (s) add(s, new D(o.v)); }
    if (!net.size) continue;
    const allInputsOurs = p.vin.length > 0 && p.vin.every((i) => ownOf(i.a));
    const fee = allInputsOurs ? new D(p.fee) : new D(0);
    const firstExternalOut = p.vout.find((o) => o.a && !ownOf(o.a))?.a ?? null;
    const firstExternalIn = p.vin.find((i) => i.a && !ownOf(i.a))?.a ?? null;
    const senders = [...net.entries()].filter(([, v]) => v.lt(0)).sort((a, b) => a[1].comparedTo(b[1]));
    const feePayer = fee.gt(0) ? senders[0]?.[0] ?? null : null;
    const movements: NormMovement[] = [];
    let seq = 0;
    for (const [sid, v] of net) {
      if (v.gt(0)) {
        movements.push({ sourceId: sid, seq: seq++, direction: "in", assetKey: "native:bitcoin", symbol: "BTC", decimals: 8, amount: btc(v), counterparty: firstExternalIn ?? senderAddress(p, ownOf, sid) });
      } else if (v.lt(0)) {
        const sent = sid === feePayer ? v.abs().minus(fee) : v.abs();
        if (sent.gt(0)) movements.push({ sourceId: sid, seq: seq++, direction: "out", assetKey: "native:bitcoin", symbol: "BTC", decimals: 8, amount: btc(sent), counterparty: firstExternalOut ?? receiverAddress(p, ownOf, sid) });
      }
    }
    const fromAddr = p.vin.find((i) => i.a)?.a ?? null;
    out.push({
      chain: "bitcoin", txHash: p.txid, timestamp: new Date(p.time * 1000),
      fromAddress: fromAddr, toAddress: firstExternalOut ?? p.vout.find((o) => o.a)?.a ?? null,
      methodSig: null, methodName: null,
      feeAsset: feePayer ? "native:bitcoin" : null, feeSymbol: feePayer ? "BTC" : null, feeAmount: feePayer ? btc(fee) : null,
      feeValueUsd: null, feePaidBySourceId: feePayer, meta: {}, movements,
    });
  }
  return out;
}

/** For a transfer between two of the user's own addresses, point each side at the other. */
function senderAddress(p: BtcTxPayload, ownOf: (a: string | null) => string | undefined, me: string): string | null {
  return p.vin.find((i) => ownOf(i.a) && ownOf(i.a) !== me)?.a ?? null;
}
function receiverAddress(p: BtcTxPayload, ownOf: (a: string | null) => string | undefined, me: string): string | null {
  return p.vout.find((o) => ownOf(o.a) && ownOf(o.a) !== me)?.a ?? null;
}
