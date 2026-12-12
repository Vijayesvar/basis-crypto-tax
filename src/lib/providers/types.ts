export interface RawRow {
  chain: string;
  txHash: string;
  timestamp: Date;
  /** normal | token:<logIndex> | internal:<n> | helius | csv_row */
  payloadKind: string;
  payload: Record<string, unknown>;
}

export interface EvmCursor {
  endpoint?: "normal" | "token" | "internal";
  startblock?: number;
  pageKey?: string;
  direction?: "from" | "to";
}

export interface FetchPage<C> {
  rows: RawRow[];
  cursor: C;
  done: boolean;
}

export interface EvmProvider {
  fetchPage(chain: string, address: string, cursor: EvmCursor, deadline: number): Promise<FetchPage<EvmCursor>>;
}

export interface SolanaCursor {
  before?: string;
}

export interface SolanaProvider {
  fetchPage(address: string, cursor: SolanaCursor, deadline: number): Promise<FetchPage<SolanaCursor>>;
}

export interface PriceQuery {
  coinId: string;
  timestamp: number; // unix seconds
}

export interface PriceProvider {
  /** Returns price strings keyed by `${coinId}@${timestamp}`. Missing keys mean no price within the search window. */
  getPrices(queries: PriceQuery[], deadline: number): Promise<Record<string, string>>;
}

export interface ContractInfoProvider {
  methodName(selector: string): Promise<string | null>;
  contractName(chain: string, address: string): Promise<string | null>;
}

export interface LlmBatchItem {
  txRef: string;
  txHash: string; // used by the fixture classifier only, never sent to the model
  payload: Record<string, unknown>;
}

export interface LlmClassifier {
  readonly name: string;
  /** Returns the raw tool input from the model. Validation happens in src/lib/classify/llm.ts. */
  classify(items: LlmBatchItem[], model: string): Promise<unknown>;
}

export interface BitcoinCursor {
  /** Last confirmed txid seen; the next page starts after it. */
  lastSeen?: string;
}

export interface BitcoinProvider {
  fetchPage(address: string, cursor: BitcoinCursor, deadline: number): Promise<FetchPage<BitcoinCursor>>;
}

/** Compact Bitcoin transaction we store as a raw row. Values are satoshis as strings. */
export interface BtcTxPayload {
  txid: string;
  time: number;
  fee: string;
  vin: { a: string | null; v: string }[];
  vout: { a: string | null; v: string }[];
}
