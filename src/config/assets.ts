/**
 * Canonical asset keys, families and price ids.
 * Token addresses verified against Circle's list: https://developers.circle.com/stablecoins/usdc-contract-addresses
 * Wrapped native addresses: see src/lib/classify/registry.ts for sources.
 */
export const USDC: Record<string, string> = {
  ethereum: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
  base: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
  arbitrum: "0xaf88d065e77c8cc2239327c5edb3a432268e5831",
  optimism: "0x0b2c639c533813f4aa9d7837caf62653d097ff85",
  polygon: "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359",
  solana: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
};

export const WRAPPED_NATIVE: Record<string, { address: string; symbol: string }> = {
  ethereum: { address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", symbol: "WETH" },
  base: { address: "0x4200000000000000000000000000000000000006", symbol: "WETH" },
  optimism: { address: "0x4200000000000000000000000000000000000006", symbol: "WETH" },
  arbitrum: { address: "0x82af49447d8a07e3bd95bd0d56f35241523fbab1", symbol: "WETH" },
  polygon: { address: "0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270", symbol: "WPOL" },
  solana: { address: "So11111111111111111111111111111111111111112", symbol: "wSOL" },
};

export const NATIVE_SYMBOL: Record<string, string> = {
  ethereum: "ETH", base: "ETH", arbitrum: "ETH", optimism: "ETH", polygon: "POL", solana: "SOL", bitcoin: "BTC",
};

export function nativeKey(chain: string): string {
  return `native:${chain}`;
}

export function tokenKey(chain: string, contract: string): string {
  if (chain === "solana") return contract === WRAPPED_NATIVE.solana!.address ? `spl:${contract}` : `spl:${contract}`;
  return `erc20:${chain}:${contract.toLowerCase()}`;
}

export const FIAT_USD = "fiat:usd";

/** Exchange symbols mapped to canonical keys. */
export const SYMBOL_TO_KEY: Record<string, string> = {
  ETH: "native:ethereum",
  USDC: `erc20:ethereum:${USDC.ethereum}`,
  SOL: "native:solana",
  BTC: "native:bitcoin",
  POL: "native:polygon",
  MATIC: "native:polygon",
  USD: FIAT_USD,
};

/** Unknown exchange symbols priced via coingecko ids. */
export const SYMBOL_TO_COINGECKO: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", USDC: "usd-coin", USDT: "tether", DAI: "dai",
  POL: "polygon-ecosystem-token", MATIC: "polygon-ecosystem-token", ARB: "arbitrum", OP: "optimism",
  LINK: "chainlink", UNI: "uniswap", AAVE: "aave", DOGE: "dogecoin", AVAX: "avalanche-2", ADA: "cardano",
};

export function symbolKey(symbol: string): string {
  const s = symbol.toUpperCase().trim();
  return SYMBOL_TO_KEY[s] ?? `symbol:${s}`;
}

const FAMILY: Record<string, string> = {};
function fam(family: string, keys: string[]) {
  for (const k of keys) FAMILY[k] = family;
}
fam("eth", [
  "native:ethereum", "native:base", "native:arbitrum", "native:optimism",
  ...["ethereum", "base", "optimism", "arbitrum"].map((c) => `erc20:${c}:${WRAPPED_NATIVE[c]!.address}`),
]);
fam("usdc", [...Object.entries(USDC).filter(([c]) => c !== "solana").map(([c, a]) => `erc20:${c}:${a}`), `spl:${USDC.solana}`]);
fam("sol", ["native:solana", `spl:${WRAPPED_NATIVE.solana!.address}`]);
fam("pol", ["native:polygon", `erc20:polygon:${WRAPPED_NATIVE.polygon!.address}`]);
fam("btc", ["native:bitcoin"]);
fam("usd", [FIAT_USD]);

export function assetFamily(assetKey: string): string {
  if (FAMILY[assetKey]) return FAMILY[assetKey]!;
  if (assetKey.startsWith("symbol:")) return assetKey.slice(7).toLowerCase();
  return assetKey;
}

export function isWrappedNative(assetKey: string): boolean {
  return Object.entries(WRAPPED_NATIVE).some(([c, w]) => assetKey === (c === "solana" ? `spl:${w.address}` : `erc20:${c}:${w.address}`));
}

export function isNative(assetKey: string): boolean {
  return assetKey.startsWith("native:");
}

export function isFiat(assetKey: string): boolean {
  return assetKey.startsWith("fiat:");
}

/** DeFiLlama coin id for an asset key, or null when there is no way to price it. */
export function llamaCoinId(assetKey: string): string | null {
  if (assetKey === FIAT_USD) return null;
  const native: Record<string, string> = {
    "native:ethereum": "coingecko:ethereum", "native:base": "coingecko:ethereum", "native:arbitrum": "coingecko:ethereum",
    "native:optimism": "coingecko:ethereum", "native:polygon": "coingecko:polygon-ecosystem-token",
    "native:solana": "coingecko:solana", "native:bitcoin": "coingecko:bitcoin",
  };
  if (native[assetKey]) return native[assetKey]!;
  if (assetKey.startsWith("erc20:")) {
    const [, chain, addr] = assetKey.split(":");
    return `${chain}:${addr}`;
  }
  if (assetKey.startsWith("spl:")) return `solana:${assetKey.slice(4)}`;
  if (assetKey.startsWith("symbol:")) {
    const cg = SYMBOL_TO_COINGECKO[assetKey.slice(7)];
    return cg ? `coingecko:${cg}` : null;
  }
  return null;
}
