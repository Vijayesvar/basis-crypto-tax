import { D } from "@/lib/util/decimal";
import type { Category, EngineFee, EngineMovement, EngineTx, Settings, TxDetails } from "@/lib/tax/types";
import { defaultSettings } from "@/lib/tax/types";

export const ETH = "native:ethereum";
export const BASE_ETH = "native:base";
export const WETH = "erc20:ethereum:0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
export const USDC = "erc20:ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
export const USDC_BASE = "erc20:base:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
export const USD = "fiat:usd";
export const TOKEN = "erc20:ethereum:0x000000000000000000000000000000000000beef";

let n = 0;
export function resetIds() {
  n = 0;
}

type LegSpec = { dir: "in" | "out"; asset: string; amount: string; usd?: string | null; source?: string; symbol?: string };

export function leg(dir: "in" | "out", asset: string, amount: string, usd?: string | null, source = "A"): LegSpec {
  return { dir, asset, amount, usd, source };
}

export function tx(
  ts: string,
  category: Category,
  legs: LegSpec[],
  opts: { fees?: { asset: string; amount: string; usd: string | null; source?: string }[]; details?: TxDetails; id?: string; hash?: string } = {},
): EngineTx {
  n += 1;
  const id = opts.id ?? `t${String(n).padStart(3, "0")}`;
  const movements: EngineMovement[] = legs.map((l, i) => ({
    id: `${id}-m${i}`,
    sourceId: l.source ?? "A",
    direction: l.dir,
    assetKey: l.asset,
    symbol: l.symbol ?? symbolOf(l.asset),
    amount: new D(l.amount),
    valueUsd: l.usd === undefined ? (l.asset === USD ? new D(l.amount) : null) : l.usd === null ? null : new D(l.usd),
  }));
  const fees: EngineFee[] = (opts.fees ?? []).map((f) => ({
    sourceId: f.source ?? "A",
    assetKey: f.asset,
    symbol: symbolOf(f.asset),
    amount: new D(f.amount),
    valueUsd: f.usd === null ? null : new D(f.usd),
  }));
  return { id, txHash: opts.hash ?? `0x${id}`, chain: "ethereum", timestamp: new Date(ts), category, movements, fees, details: opts.details };
}

function symbolOf(asset: string): string {
  if (asset === ETH || asset === BASE_ETH) return "ETH";
  if (asset === WETH) return "WETH";
  if (asset === USDC || asset === USDC_BASE) return "USDC";
  if (asset === USD) return "USD";
  return "TOKEN";
}

export function settings(over: Partial<Settings> = {}): Settings {
  return { ...defaultSettings(2025), ...over };
}
