/**
 * Known contracts per chain. Small and correct rather than large and guessed; the LLM covers the rest.
 * Every entry names where it was verified. Addresses are lowercased (EVM) or exact (Solana).
 * Re-check these against the cited sources before launch.
 */
export type RegistryKind = "wrapper" | "dex" | "bridge" | "staking" | "lending" | "exchange";

export interface RegistryEntry {
  chain: string;
  address: string;
  label: string;
  kind: RegistryKind;
  verifiedFrom: string;
}

const E: RegistryEntry[] = [
  // Wrappers
  { chain: "ethereum", address: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", label: "WETH", kind: "wrapper", verifiedFrom: "https://etherscan.io/token/0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2" },
  { chain: "base", address: "0x4200000000000000000000000000000000000006", label: "WETH", kind: "wrapper", verifiedFrom: "https://docs.base.org/base-chain/network-information/base-contracts" },
  { chain: "optimism", address: "0x4200000000000000000000000000000000000006", label: "WETH", kind: "wrapper", verifiedFrom: "https://docs.optimism.io/chain/addresses" },
  { chain: "arbitrum", address: "0x82af49447d8a07e3bd95bd0d56f35241523fbab1", label: "WETH", kind: "wrapper", verifiedFrom: "https://arbiscan.io/token/0x82af49447d8a07e3bd95bd0d56f35241523fbab1" },
  { chain: "polygon", address: "0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270", label: "WPOL", kind: "wrapper", verifiedFrom: "https://polygonscan.com/token/0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270" },
  { chain: "solana", address: "So11111111111111111111111111111111111111112", label: "Wrapped SOL", kind: "wrapper", verifiedFrom: "https://solscan.io/token/So11111111111111111111111111111111111111112" },

  // DEX routers and aggregators
  { chain: "ethereum", address: "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad", label: "Uniswap Universal Router", kind: "dex", verifiedFrom: "https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments" },
  { chain: "ethereum", address: "0x7a250d5630b4cf539739df2c5dacb4c659f2488d", label: "Uniswap V2 Router", kind: "dex", verifiedFrom: "https://docs.uniswap.org/contracts/v2/reference/smart-contracts/v2-deployments" },
  { chain: "ethereum", address: "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45", label: "Uniswap SwapRouter02", kind: "dex", verifiedFrom: "https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments" },
  { chain: "ethereum", address: "0x1111111254eeb25477b68fb85ed929f73a960582", label: "1inch Router v5", kind: "dex", verifiedFrom: "https://etherscan.io/address/0x1111111254eeb25477b68fb85ed929f73a960582" },
  { chain: "ethereum", address: "0x111111125421ca6dc452d289314280a0f8842a65", label: "1inch Router v6", kind: "dex", verifiedFrom: "https://etherscan.io/address/0x111111125421ca6dc452d289314280a0f8842a65" },
  { chain: "ethereum", address: "0xdef1c0ded9bec7f1a1670819833240f027b25eff", label: "0x Exchange Proxy", kind: "dex", verifiedFrom: "https://etherscan.io/address/0xdef1c0ded9bec7f1a1670819833240f027b25eff" },
  { chain: "ethereum", address: "0x9008d19f58aabd9ed0d60971565aa8510560ab41", label: "CoW Protocol Settlement", kind: "dex", verifiedFrom: "https://docs.cow.fi/cow-protocol/reference/contracts/core" },
  { chain: "solana", address: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4", label: "Jupiter Aggregator v6", kind: "dex", verifiedFrom: "https://solscan.io/account/JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" },

  // Bridges
  { chain: "ethereum", address: "0x3154cf16ccdb4c6d922629664174b904d80f2c35", label: "Base L1 Standard Bridge", kind: "bridge", verifiedFrom: "https://docs.base.org/base-chain/network-information/base-contracts" },
  { chain: "ethereum", address: "0x99c9fc46f92e8a1c0dec1b1747d010903e884be1", label: "Optimism L1 Standard Bridge", kind: "bridge", verifiedFrom: "https://docs.optimism.io/chain/addresses" },
  { chain: "ethereum", address: "0x72ce9c846789fdb6fc1f34ac4ad25dd9ef7031ef", label: "Arbitrum L1 Gateway Router", kind: "bridge", verifiedFrom: "https://docs.arbitrum.io/build-decentralized-apps/reference/contract-addresses" },
  { chain: "ethereum", address: "0x5c7bcd6e7de5423a257d81b442095a1a6ced35c5", label: "Across SpokePool", kind: "bridge", verifiedFrom: "https://docs.across.to/reference/contract-addresses" },

  // Staking
  { chain: "ethereum", address: "0xae7ab96520de3a18e5e111b5eaab095312d7fe84", label: "Lido stETH", kind: "staking", verifiedFrom: "https://docs.lido.fi/deployed-contracts/" },
  { chain: "ethereum", address: "0xae78736cd615f374d3085123a210448e74fc6393", label: "Rocket Pool rETH", kind: "staking", verifiedFrom: "https://docs.rocketpool.net/overview/contracts-integrations" },

  // Lending
  { chain: "ethereum", address: "0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2", label: "Aave V3 Pool", kind: "lending", verifiedFrom: "https://aave.com/docs/resources/addresses" },
  { chain: "ethereum", address: "0xc3d688b66703497daa19211eedff47f25384cdc3", label: "Compound V3 cUSDCv3", kind: "lending", verifiedFrom: "https://docs.compound.finance/" },
];

export class Registry {
  private map = new Map<string, RegistryEntry>();
  constructor(entries: RegistryEntry[]) {
    for (const e of entries) this.map.set(`${e.chain}:${e.chain === "solana" ? e.address : e.address.toLowerCase()}`, e);
  }
  get(chain: string, address: string | null | undefined): RegistryEntry | null {
    if (!address) return null;
    return this.map.get(`${chain}:${chain === "solana" ? address : address.toLowerCase()}`) ?? null;
  }
  with(extra: RegistryEntry[]): Registry {
    return new Registry([...this.map.values(), ...extra]);
  }
}

export const REGISTRY = new Registry(E);
export const REGISTRY_ENTRIES = E;
