export interface NormMovement {
  sourceId: string;
  seq: number;
  direction: "in" | "out";
  assetKey: string;
  symbol: string;
  decimals: number;
  amount: string;
  counterparty: string | null;
  /** Authoritative USD value from the source itself (e.g. a CSV trade's own USD amount). */
  presetValueUsd?: string;
}

export interface TxMeta {
  tokenNames?: Record<string, string>;
  recipientCounts?: Record<string, number>;
  failed?: boolean;
  programIds?: string[];
  heliusType?: string;
  heliusSource?: string;
  csvType?: string;
  csvSubtype?: string | null;
  externalHash?: string | null;
  note?: string | null;
  synthesized?: string;
}

export interface NormTx {
  chain: string;
  txHash: string;
  timestamp: Date;
  fromAddress: string | null;
  toAddress: string | null;
  methodSig: string | null;
  methodName: string | null;
  feeAsset: string | null;
  feeSymbol: string | null;
  feeAmount: string | null;
  feeValueUsd: string | null;
  feePaidBySourceId: string | null;
  meta: TxMeta;
  movements: NormMovement[];
}

/** Own addresses: key `${chain}:${address}` (EVM lowercased) -> sourceId */
export type OwnMap = Map<string, string>;

/** Solana and legacy Bitcoin addresses are case-sensitive base58; EVM and bech32 Bitcoin addresses are not. */
export const ownKey = (chain: string, address: string) =>
  `${chain}:${chain === "solana" || (chain === "bitcoin" && !/^bc1/i.test(address)) ? address : address.toLowerCase()}`;
