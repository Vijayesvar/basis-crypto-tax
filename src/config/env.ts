export const env = {
  get databaseUrl() { return process.env.DATABASE_URL || ""; },
  get appUrl() { return process.env.APP_URL || "http://localhost:3000"; },
  get mockProviders() { return process.env.MOCK_PROVIDERS === "true"; },
  get anthropicKey() { return process.env.ANTHROPIC_API_KEY || ""; },
  get modelFast() { return process.env.LLM_MODEL_FAST || "claude-haiku-5-5"; },
  get modelSmart() { return process.env.LLM_MODEL_SMART || "claude-sonnet-5-5"; },
  get llmMaxTxPerCall() { return Number(process.env.LLM_MAX_TX_PER_CALL || 20); },
  get etherscanKey() { return process.env.ETHERSCAN_API_KEY || ""; },
  get etherscanRps() { return Number(process.env.ETHERSCAN_RPS || 3); },
  get alchemyKey() { return process.env.ALCHEMY_API_KEY || ""; },
  get heliusKey() { return process.env.HELIUS_API_KEY || ""; },
  get heliusBaseUrl() { return process.env.HELIUS_BASE_URL || "https://api-mainnet.helius-rpc.com"; },
  /** Esplora-compatible Bitcoin API. Keyless. */
  get bitcoinApiUrl() { return process.env.BITCOIN_API_URL || "https://mempool.space/api"; },
  get stripePreorderLink() { return process.env.STRIPE_PREORDER_LINK || ""; },
  evmProviderFor(chain: string): "etherscan" | "alchemy" {
    const explicit = process.env[`EVM_PROVIDER_${chain.toUpperCase()}`];
    if (explicit === "alchemy" || explicit === "etherscan") return explicit;
    // Etherscan V2 free plan does not cover Base or OP Mainnet (docs.etherscan.io/supported-chains).
    if ((chain === "base" || chain === "optimism") && this.alchemyKey) return "alchemy";
    return "etherscan";
  },
};

/** Keys required for live mode. Returns human-readable problems, empty when OK. */
export function missingLiveKeys(): string[] {
  const out: string[] = [];
  if (!env.etherscanKey && !env.alchemyKey) out.push("ETHERSCAN_API_KEY (or ALCHEMY_API_KEY) is not set, so EVM wallets can't be fetched.");
  if (!env.heliusKey) out.push("HELIUS_API_KEY is not set, so Solana wallets can't be fetched.");
  if (!env.anthropicKey) out.push("ANTHROPIC_API_KEY is not set, so transactions the rules can't classify will all become questions.");
  return out;
}
