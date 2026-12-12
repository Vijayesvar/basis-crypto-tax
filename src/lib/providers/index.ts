import { env } from "@/config/env";
import { AlchemyProvider } from "./alchemy";
import { AnthropicClassifier } from "./anthropic";
import { FixtureContractInfo, LiveContractInfo } from "./contractInfo";
import { DefiLlamaProvider } from "./defillama";
import { EtherscanProvider } from "./etherscan";
import { FixtureEvmProvider, FixtureLlmClassifier, FixturePriceProvider, FixtureSolanaProvider } from "./fixtures";
import { HeliusProvider } from "./helius";
import type { ContractInfoProvider, EvmProvider, LlmClassifier, PriceProvider, SolanaProvider } from "./types";

export interface Providers {
  mock: boolean;
  evm(chain: string): EvmProvider;
  solana: SolanaProvider;
  prices: PriceProvider;
  contractInfo: ContractInfoProvider;
  llm: LlmClassifier | null;
}

let overrides: Partial<Providers> | null = null;
/** Tests can swap individual adapters. */
export function setProviderOverrides(o: Partial<Providers> | null) {
  overrides = o;
}

export function getProviders(opts: { demo: boolean }): Providers {
  const mock = opts.demo || env.mockProviders;
  let base: Providers;
  if (mock) {
    const evm = new FixtureEvmProvider();
    base = { mock, evm: () => evm, solana: new FixtureSolanaProvider(), prices: new FixturePriceProvider(), contractInfo: new FixtureContractInfo(), llm: new FixtureLlmClassifier() };
  } else {
    const etherscan = new EtherscanProvider();
    const alchemy = new AlchemyProvider();
    base = {
      mock,
      evm: (chain) => (env.evmProviderFor(chain) === "alchemy" ? alchemy : etherscan),
      solana: new HeliusProvider(),
      prices: new DefiLlamaProvider(),
      contractInfo: new LiveContractInfo(),
      llm: env.anthropicKey ? new AnthropicClassifier() : null,
    };
  }
  return { ...base, ...(overrides ?? {}) };
}

export type { EvmProvider, SolanaProvider, PriceProvider, ContractInfoProvider, LlmClassifier } from "./types";
