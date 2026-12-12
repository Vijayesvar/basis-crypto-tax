import { D } from "@/lib/util/decimal";
import { USDC, WRAPPED_NATIVE } from "@/config/assets";
import type { RawRow } from "@/lib/providers/types";
import { ownKey, type NormMovement, type NormTx, type OwnMap } from "./types";

const KNOWN_MINTS: Record<string, { symbol: string; decimals: number }> = {
  [USDC.solana!]: { symbol: "USDC", decimals: 6 },
  [WRAPPED_NATIVE.solana!.address]: { symbol: "wSOL", decimals: 9 },
};

interface HeliusTx {
  signature: string;
  timestamp: number;
  type?: string;
  source?: string;
  fee?: number;
  feePayer?: string;
  transactionError?: unknown;
  nativeTransfers?: { fromUserAccount: string; toUserAccount: string; amount: number | string }[];
  tokenTransfers?: { fromUserAccount: string; toUserAccount: string; mint: string; tokenAmount: number | string; symbol?: string }[];
  instructions?: { programId: string }[];
}

/**
 * One transaction per signature. Legs from nativeTransfers and tokenTransfers that touch own addresses.
 * Helius sends amounts as JSON numbers; they are converted through their string form straight into Decimal.
 */
export function normalizeSolana(rows: RawRow[], own: OwnMap): NormTx[] {
  const seen = new Set<string>();
  const out: NormTx[] = [];
  for (const r of rows) {
    if (seen.has(r.txHash)) continue;
    seen.add(r.txHash);
    const t = r.payload as unknown as HeliusTx;
    const ownOf = (a?: string) => (a ? own.get(ownKey("solana", a)) : undefined);
    const movements: NormMovement[] = [];
    let seq = 0;
    const add = (from: string, to: string, assetKey: string, symbol: string, decimals: number, amount: string) => {
      if (new D(amount).isZero()) return;
      const f = ownOf(from);
      const tt = ownOf(to);
      if (f && tt && f === tt) return;
      if (f) movements.push({ sourceId: f, seq: seq++, direction: "out", assetKey, symbol, decimals, amount, counterparty: to || null });
      if (tt) movements.push({ sourceId: tt, seq: seq++, direction: "in", assetKey, symbol, decimals, amount, counterparty: from || null });
    };
    const failed = Boolean(t.transactionError);
    if (!failed) {
      for (const n of t.nativeTransfers ?? []) add(n.fromUserAccount, n.toUserAccount, "native:solana", "SOL", 9, new D(String(n.amount)).div(1e9).toFixed());
      for (const tk of t.tokenTransfers ?? []) {
        const known = KNOWN_MINTS[tk.mint];
        add(tk.fromUserAccount, tk.toUserAccount, `spl:${tk.mint}`, tk.symbol ?? known?.symbol ?? `${tk.mint.slice(0, 4)}...`, known?.decimals ?? 0, new D(String(tk.tokenAmount)).toFixed());
      }
    }
    const payer = ownOf(t.feePayer);
    const feeAmount = payer && t.fee ? new D(String(t.fee)).div(1e9).toFixed() : null;
    const programIds = [...new Set((t.instructions ?? []).map((i) => i.programId))];
    out.push({
      chain: "solana", txHash: t.signature, timestamp: new Date(t.timestamp * 1000),
      fromAddress: t.feePayer ?? null, toAddress: programIds[0] ?? null, methodSig: null, methodName: t.type && t.type !== "UNKNOWN" ? t.type.toLowerCase() : null,
      feeAsset: feeAmount ? "native:solana" : null, feeSymbol: feeAmount ? "SOL" : null, feeAmount, feeValueUsd: null, feePaidBySourceId: feeAmount ? payer! : null,
      meta: { programIds, heliusType: t.type, heliusSource: t.source, failed: failed || undefined },
      movements,
    });
  }
  return out;
}
