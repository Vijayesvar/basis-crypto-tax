import { D } from "@/lib/util/decimal";
import { assetFamily, isFiat } from "@/config/assets";
import { ownKey } from "@/lib/normalize/types";
import type { Registry } from "./registry";
import type { ClassifyTx, Pair } from "./types";
import type { OwnMap } from "@/lib/normalize/types";

const H = 3600 * 1000;

function within(a: import("@/lib/util/decimal").Dec, b: import("@/lib/util/decimal").Dec, pct: number): boolean {
  const max = D.max(a, b);
  if (max.isZero()) return true;
  return a.minus(b).abs().div(max).lte(pct);
}

function soleLeg(tx: ClassifyTx, dir: "in" | "out") {
  const legs = tx.movements.filter((m) => !isFiat(m.assetKey));
  if (legs.length !== 1 || legs[0]!.direction !== dir) return null;
  return legs[0]!;
}

const isExchange = (tx: ClassifyTx) => tx.chain.startsWith("exchange:");

/**
 * Section 9.3: exchange withdrawal <-> on-chain receive, on-chain send <-> exchange deposit.
 * Same asset family, amounts within 1%, timestamps within 6 hours. A matching tx hash wins outright.
 */
export function matchExchangeTransfers(txs: ClassifyTx[], own: OwnMap): Map<string, Pair> {
  const pairs = new Map<string, Pair>();
  const exOut = txs.filter((t) => isExchange(t) && t.meta.csvType === "withdrawal" && soleLeg(t, "out"));
  const exIn = txs.filter((t) => isExchange(t) && t.meta.csvType === "deposit" && soleLeg(t, "in"));
  const chainIn = txs.filter((t) => !isExchange(t) && soleLeg(t, "in") && !own.has(ownKey(t.chain, soleLeg(t, "in")!.counterparty ?? "")));
  const chainOut = txs.filter((t) => !isExchange(t) && soleLeg(t, "out") && !own.has(ownKey(t.chain, soleLeg(t, "out")!.counterparty ?? "")));

  const run = (sends: ClassifyTx[], receives: ClassifyTx[], sendDir: "out", recvDir: "in") => {
    for (const s of sends) {
      if (pairs.has(s.id)) continue;
      const sl = soleLeg(s, sendDir)!;
      const sHash = (s.meta.externalHash ?? (isExchange(s) ? null : s.txHash))?.toLowerCase();
      let best: { tx: ClassifyTx; hash: boolean; dt: number } | null = null;
      for (const r of receives) {
        if (pairs.has(r.id)) continue;
        const rl = soleLeg(r, recvDir)!;
        const rHash = (r.meta.externalHash ?? (isExchange(r) ? null : r.txHash))?.toLowerCase();
        const hash = Boolean(sHash && rHash && sHash === rHash);
        if (!hash) {
          if (assetFamily(sl.assetKey) !== assetFamily(rl.assetKey)) continue;
          if (!within(sl.amount, rl.amount, 0.01)) continue;
          if (Math.abs(s.timestamp.getTime() - r.timestamp.getTime()) > 6 * H) continue;
        }
        const dt = Math.abs(s.timestamp.getTime() - r.timestamp.getTime());
        if (!best || (hash && !best.hash) || (hash === best.hash && dt < best.dt)) best = { tx: r, hash, dt };
      }
      if (best) {
        pairs.set(s.id, { pairTransactionId: best.tx.id, kind: "exchange", hashMatch: best.hash });
        pairs.set(best.tx.id, { pairTransactionId: s.id, kind: "exchange", hashMatch: best.hash });
      }
    }
  };
  run(exOut, chainIn, "out", "in");
  run(chainOut, exIn, "out", "in");
  return pairs;
}

/** Rule R4: out to a known bridge, matching in (same family, within 2%, within 2 hours) on another own chain address. */
export function matchBridges(txs: ClassifyTx[], registry: Registry, taken: Map<string, Pair>): Map<string, Pair> {
  const pairs = new Map<string, Pair>();
  const outs = txs.filter((t) => !isExchange(t) && !taken.has(t.id) && soleLeg(t, "out"));
  const ins = txs.filter((t) => !isExchange(t) && !taken.has(t.id) && soleLeg(t, "in"));
  for (const o of outs) {
    const ol = soleLeg(o, "out")!;
    const bridge = registry.get(o.chain, ol.counterparty) ?? registry.get(o.chain, o.toAddress);
    if (!bridge || bridge.kind !== "bridge") continue;
    let best: ClassifyTx | null = null;
    for (const i of ins) {
      if (i.chain === o.chain || pairs.has(i.id)) continue;
      const il = soleLeg(i, "in")!;
      const dt = i.timestamp.getTime() - o.timestamp.getTime();
      if (dt < -10 * 60 * 1000 || dt > 2 * H) continue;
      if (assetFamily(il.assetKey) !== assetFamily(ol.assetKey)) continue;
      if (!within(ol.amount, il.amount, 0.02)) continue;
      if (!best || Math.abs(dt) < Math.abs(best.timestamp.getTime() - o.timestamp.getTime())) best = i;
    }
    if (best) {
      pairs.set(o.id, { pairTransactionId: best.id, kind: "bridge", hashMatch: false, label: bridge.label });
      pairs.set(best.id, { pairTransactionId: o.id, kind: "bridge", hashMatch: false, label: bridge.label });
    }
  }
  return pairs;
}
