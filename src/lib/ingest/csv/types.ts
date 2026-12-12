export type GenericType = "buy" | "sell" | "trade" | "deposit" | "withdrawal" | "income";

/** One normalized exchange row. Amounts are decimal strings, never numbers. */
export interface GenericRow {
  index: number;
  timestamp: string; // ISO UTC
  type: GenericType;
  asset: string;
  amount: string;
  quoteAsset: string | null;
  quoteAmount: string | null;
  feeAsset: string | null;
  feeAmount: string | null;
  txHash: string | null;
  note: string | null;
  /** e.g. "staking" for staking income rows */
  subtype: string | null;
  counterparty: string | null;
}

export class CsvFormatError extends Error {}

export const GENERIC_TEMPLATE = `timestamp_utc,type,asset,amount,quote_asset,quote_amount,fee_asset,fee_amount,tx_hash,note
2025-02-03T14:22:00Z,buy,ETH,1.5,USD,4200,USD,4.99,,
2025-03-10T09:00:00Z,sell,ETH,0.5,USD,1600,USD,2.10,,
2025-04-01T12:00:00Z,withdrawal,ETH,1.0,,,ETH,0.0005,,to my Ledger
2025-05-01T00:00:00Z,income,USDC,12.5,,,,,,staking reward
`;

/** Strip currency symbols and thousands separators, keep sign. Returns null for blanks. */
export function cleanAmount(v: string | undefined | null): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim().replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1");
  if (s === "" || s === "-") return null;
  if (!/^-?\d*\.?\d+(e-?\d+)?$/i.test(s)) return null;
  return s;
}

export function normKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, "");
}
