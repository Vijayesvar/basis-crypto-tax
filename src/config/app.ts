export const APP_NAME = "Basis";
export const TAGLINE = "Your crypto taxes, reconciled by an agent. You answer the questions only you can.";

export const EVM_CHAINS = ["ethereum", "base", "arbitrum", "optimism", "polygon"] as const;
export type EvmChain = (typeof EVM_CHAINS)[number];
export const ALL_CHAINS = [...EVM_CHAINS, "solana"] as const;
export type Chain = (typeof ALL_CHAINS)[number];

export const CHAIN_INFO: Record<Chain, { label: string; chainId?: number; explorerTx: string; nativeSymbol: string }> = {
  ethereum: { label: "Ethereum", chainId: 1, explorerTx: "https://etherscan.io/tx/", nativeSymbol: "ETH" },
  base: { label: "Base", chainId: 8453, explorerTx: "https://basescan.org/tx/", nativeSymbol: "ETH" },
  arbitrum: { label: "Arbitrum", chainId: 42161, explorerTx: "https://arbiscan.io/tx/", nativeSymbol: "ETH" },
  optimism: { label: "Optimism", chainId: 10, explorerTx: "https://optimistic.etherscan.io/tx/", nativeSymbol: "ETH" },
  polygon: { label: "Polygon", chainId: 137, explorerTx: "https://polygonscan.com/tx/", nativeSymbol: "POL" },
  solana: { label: "Solana", explorerTx: "https://solscan.io/tx/", nativeSymbol: "SOL" },
};

export function explorerUrl(chain: string, txHash: string): string | null {
  if (chain in CHAIN_INFO && !txHash.startsWith("csv:")) return CHAIN_INFO[chain as Chain].explorerTx + txHash;
  return null;
}

export function chainLabel(chain: string): string {
  if (chain in CHAIN_INFO) return CHAIN_INFO[chain as Chain].label;
  if (chain.startsWith("exchange:")) return "Exchange";
  return chain;
}

export const PRICING = {
  label: "Launch pricing, pay when it's ready",
  pastYearsNote: "Past years: $149 per year of history.",
  tiers: [
    { id: "starter", name: "Starter", price: 99, period: "yr", features: ["Up to 500 transactions"] },
    { id: "defi", name: "DeFi", price: 299, period: "yr", features: ["Up to 5,000 transactions", "All chains", "Priority support"] },
    { id: "heavy", name: "Heavy", price: 599, period: "yr", features: ["Up to 25,000 transactions"] },
  ],
} as const;

export const DISCLAIMER = `Prepared by ${APP_NAME} software from data you provided and approved. Not tax advice.`;

export const CONFIDENCE_AUTO = 0.85;
export const TIME_BUDGET_MS = 15000;
