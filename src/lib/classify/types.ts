import type { Dec } from "@/lib/util/decimal";
import type { Category, Settings } from "@/lib/tax/types";
import type { OwnMap, TxMeta } from "@/lib/normalize/types";
import type { Registry } from "./registry";

export interface CMovement {
  id: string;
  sourceId: string;
  direction: "in" | "out";
  assetKey: string;
  symbol: string;
  amount: Dec;
  valueUsd: Dec | null;
  priceSource: string | null;
  counterparty: string | null;
}

export interface ClassifyTx {
  id: string;
  chain: string;
  txHash: string;
  timestamp: Date;
  fromAddress: string | null;
  toAddress: string | null;
  methodName: string | null;
  methodSig: string | null;
  contractName: string | null;
  feeAmount: Dec | null;
  feePaidBySourceId: string | null;
  meta: TxMeta;
  movements: CMovement[];
}

export interface Pair {
  pairTransactionId: string;
  kind: "exchange" | "bridge";
  hashMatch: boolean;
  label?: string;
}

export interface ClassifyContext {
  own: OwnMap;
  sourceLabels: Record<string, string>;
  registry: Registry;
  settings: Settings;
  pairs: Map<string, Pair>;
  spamAssets: Set<string>;
}

export type QuestionKind = "outbound_unknown" | "inbound_unknown" | "missing_basis" | "missing_price" | "classification_check";

export interface ClassResult {
  category: Category;
  confidence: number;
  rationale: string;
  source: "rule" | "llm" | "user";
  ruleId: string | null;
  model: string | null;
  details: Record<string, unknown>;
  questionKind?: QuestionKind;
  questionForUser?: string;
}
