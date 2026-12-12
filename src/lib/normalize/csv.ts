import { FIAT_USD, symbolKey } from "@/config/assets";
import type { GenericRow } from "@/lib/ingest/csv/types";
import type { NormMovement, NormTx } from "./types";

/** Each CSV row becomes one transaction on chain "exchange:<sourceId>". USD legs use fiat:usd and never create lots. */
export function normalizeCsv(rows: GenericRow[], sourceId: string): NormTx[] {
  return rows.map((r) => {
    const movements: NormMovement[] = [];
    let seq = 0;
    const leg = (direction: "in" | "out", symbol: string, amount: string, presetValueUsd?: string) => {
      const assetKey = symbolKey(symbol);
      movements.push({ sourceId, seq: seq++, direction, assetKey, symbol: symbol.toUpperCase(), decimals: assetKey === FIAT_USD ? 2 : 18, amount, counterparty: r.counterparty, presetValueUsd });
    };
    const usdQuote = r.quoteAsset === "USD" && r.quoteAmount ? r.quoteAmount : undefined;
    switch (r.type) {
      case "buy":
        leg("in", r.asset, r.amount, usdQuote);
        if (r.quoteAsset && r.quoteAmount) leg("out", r.quoteAsset, r.quoteAmount, r.quoteAsset === "USD" ? r.quoteAmount : undefined);
        break;
      case "sell":
        leg("out", r.asset, r.amount, usdQuote);
        if (r.quoteAsset && r.quoteAmount) leg("in", r.quoteAsset, r.quoteAmount, r.quoteAsset === "USD" ? r.quoteAmount : undefined);
        break;
      case "trade":
        leg("in", r.asset, r.amount);
        if (r.quoteAsset && r.quoteAmount) leg("out", r.quoteAsset, r.quoteAmount);
        break;
      case "withdrawal":
        leg("out", r.asset, r.amount);
        break;
      case "deposit":
      case "income":
        leg("in", r.asset, r.amount);
        break;
    }
    const feeKey = r.feeAsset ? symbolKey(r.feeAsset) : null;
    return {
      chain: `exchange:${sourceId}`,
      txHash: `csv:${sourceId.slice(0, 8)}:${r.index}`,
      timestamp: new Date(r.timestamp),
      fromAddress: null, toAddress: r.counterparty, methodSig: null, methodName: null,
      feeAsset: r.feeAmount ? feeKey : null, feeSymbol: r.feeAmount ? r.feeAsset : null, feeAmount: r.feeAmount,
      feeValueUsd: r.feeAmount && feeKey === FIAT_USD ? r.feeAmount : null,
      feePaidBySourceId: r.feeAmount ? sourceId : null,
      meta: { csvType: r.type, csvSubtype: r.subtype, externalHash: r.txHash, note: r.note },
      movements,
    };
  });
}
