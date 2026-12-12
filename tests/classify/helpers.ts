import { D } from "@/lib/util/decimal";
import { REGISTRY } from "@/lib/classify/registry";
import { defaultSettings } from "@/lib/tax/types";
import type { ClassifyContext, ClassifyTx, CMovement } from "@/lib/classify/types";
import type { TxMeta } from "@/lib/normalize/types";

export const A = "0xaaaa000000000000000000000000000000000001";
export const B = "0xbbbb000000000000000000000000000000000002";
export const X = "0x9999000000000000000000000000000000000009";
export const UNI = "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad";
export const WETH = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
export const ACROSS = "0x5c7bcd6e7de5423a257d81b442095a1a6ced35c5";
export const STETH = "0xae7ab96520de3a18e5e111b5eaab095312d7fe84";

export function ctx(over: Partial<ClassifyContext> = {}): ClassifyContext {
  return {
    own: new Map([["ethereum:" + A, "sA"], ["ethereum:" + B, "sB"], ["base:" + A, "sAbase"]]),
    sourceLabels: { sA: "MetaMask", sB: "Ledger", sAbase: "MetaMask (base)", sCB: "Coinbase" },
    registry: REGISTRY, settings: defaultSettings(2025), pairs: new Map(), spamAssets: new Set(), ...over,
  };
}

let n = 0;
type L = { dir: "in" | "out"; asset: string; sym: string; amt: string; usd?: string | null; cp?: string | null; src?: string; ps?: string | null };
export function ctx_tx(legs: L[], o: Partial<ClassifyTx> & { meta?: TxMeta } = {}): ClassifyTx {
  n++;
  const movements: CMovement[] = legs.map((l, i) => ({
    id: `m${n}-${i}`, sourceId: l.src ?? "sA", direction: l.dir, assetKey: l.asset, symbol: l.sym, amount: new D(l.amt),
    valueUsd: l.usd === null || l.usd === undefined ? null : new D(l.usd), priceSource: l.ps ?? (l.usd ? "defillama" : "missing"), counterparty: l.cp ?? null,
  }));
  return {
    id: `tx${n}`, chain: "ethereum", txHash: `0x${n.toString(16).padStart(64, "0")}`, timestamp: new Date("2025-03-01T00:00:00Z"), fromAddress: A, toAddress: null,
    methodName: null, methodSig: null, contractName: null, feeAmount: new D("0.001"), feePaidBySourceId: "sA", meta: {}, movements, ...o,
  };
}
