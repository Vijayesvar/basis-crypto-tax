import type { Dec } from "@/lib/util/decimal";

export const CATEGORIES = [
  "self_transfer", "buy", "sell", "swap", "wrap", "bridge", "lp_deposit", "lp_withdrawal",
  "stake_deposit", "stake_withdrawal", "income_airdrop", "income_staking", "income_other",
  "payment_sent", "gift_sent", "gift_received", "fee_only", "spam", "unknown",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  self_transfer: "Own transfer", buy: "Buy", sell: "Sell", swap: "Swap", wrap: "Wrap", bridge: "Bridge",
  lp_deposit: "Add liquidity", lp_withdrawal: "Remove liquidity", stake_deposit: "Stake / deposit",
  stake_withdrawal: "Unstake / withdraw", income_airdrop: "Airdrop income", income_staking: "Staking income",
  income_other: "Other income", payment_sent: "Payment sent", gift_sent: "Gift sent", gift_received: "Gift received",
  fee_only: "Fee only", spam: "Spam", unknown: "Needs your answer",
};

export interface Settings {
  taxYear: number;
  timezone: string;
  lotMethod: "FIFO" | "HIFO";
  feeTreatment: "adjust" | "ignore";
  gasDisposal: boolean;
  /** Form 8949 only: combine network-fee lines per wallet, asset and day. Doesn't change any totals. */
  combineFeeLines: boolean;
  wrapTaxable: boolean;
  depositTaxable: boolean;
  bridgeAsSelfTransfer: boolean;
  spamThresholdRecipients: number;
}

export function defaultSettings(taxYear: number): Settings {
  return {
    taxYear,
    timezone: "UTC",
    lotMethod: "FIFO",
    feeTreatment: "adjust",
    gasDisposal: true,
    combineFeeLines: true,
    wrapTaxable: false,
    depositTaxable: false,
    bridgeAsSelfTransfer: true,
    spamThresholdRecipients: 20,
  };
}

export type IncomeType = "airdrop" | "staking" | "reward" | "other";
export type LotOrigin = "purchase" | "swap" | "income" | "transfer_in" | "unknown_basis" | "wrap";

export interface EngineMovement {
  id: string;
  sourceId: string;
  direction: "in" | "out";
  assetKey: string;
  symbol: string;
  amount: Dec;
  valueUsd: Dec | null;
}

export interface EngineFee {
  sourceId: string;
  assetKey: string;
  symbol: string;
  amount: Dec;
  valueUsd: Dec | null;
}

export interface TxDetails {
  /** Other half of a matched exchange/wallet transfer or bridge. Both halves are merged before processing. */
  pairTransactionId?: string;
  /** User-supplied cash received for an off-platform sale. */
  proceedsUsd?: string;
  /** User-supplied giver's basis for a gift received. */
  giftBasisUsd?: string;
  refund?: boolean;
  incomeType?: IncomeType;
}

export interface EngineTx {
  id: string;
  txHash: string;
  chain: string;
  timestamp: Date;
  category: Category;
  movements: EngineMovement[];
  fees: EngineFee[];
  details?: TxDetails;
}

export interface ManualLot {
  id: string;
  sourceId: string;
  assetKey: string;
  amount: Dec;
  acquiredAt: Date;
  costBasisUsd: Dec;
}

export interface EngineInput {
  transactions: EngineTx[];
  settings: Settings;
  manualLots?: ManualLot[];
}

export interface Lot {
  id: string;
  sourceId: string;
  assetKey: string;
  acquiredAt: Date;
  amount: Dec;
  remaining: Dec;
  costBasisUsd: Dec;
  origin: LotOrigin;
  originTransactionId: string | null;
  parentLotId: string | null;
}

export interface DisposalEvent {
  kind: "disposal";
  transactionId: string;
  sourceId: string;
  assetKey: string;
  symbol: string;
  amount: Dec;
  acquiredAt: Date;
  disposedAt: Date;
  proceedsUsd: Dec;
  costBasisUsd: Dec;
  gainUsd: Dec;
  term: "short" | "long";
  lotId: string;
  basisUnknown: boolean;
  isFee: boolean;
}

export interface IncomeEvent {
  kind: "income";
  transactionId: string;
  sourceId: string;
  assetKey: string;
  symbol: string;
  amount: Dec;
  receivedAt: Date;
  valueUsd: Dec;
  incomeType: IncomeType;
}

export type TaxEvent = DisposalEvent | IncomeEvent;

export interface EngineWarning {
  transactionId: string | null;
  code: "gift_sent" | "gift_basis_fmv" | "missing_price" | "unknown_basis" | "untracked_out" | "untracked_in" | "unresolved" | "fee_shortfall";
  message: string;
}

export interface MissingBasis {
  transactionId: string;
  sourceId: string;
  assetKey: string;
  symbol: string;
  shortfall: Dec;
  disposedAt: Date;
  proceedsUsd: Dec;
}

export interface EngineResult {
  lots: Lot[];
  events: TaxEvent[];
  warnings: EngineWarning[];
  missingBasis: MissingBasis[];
  /** One short plain-English line per transaction describing its tax effect. */
  txEffects: Record<string, string>;
}
