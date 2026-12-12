/**
 * Alchemy alchemy_getAssetTransfers fallback for EVM chains your Etherscan plan does not cover.
 * Docs: https://docs.alchemy.com/reference/alchemy-getassettransfers
 * Rows are converted to the Etherscan row shape so normalization has one code path.
 * Limitation: asset transfers carry no gas data, so fees are not recorded for Alchemy-fetched chains.
 */
import { env } from "@/config/env";
import { fetchJson, ProviderError, RateLimiter } from "./http";
import type { EvmCursor, EvmProvider, FetchPage, RawRow } from "./types";

const NETWORK: Record<string, string> = {
  ethereum: "eth-mainnet", base: "base-mainnet", arbitrum: "arb-mainnet", optimism: "opt-mainnet", polygon: "polygon-mainnet",
};
const limiter = new RateLimiter(10);

interface Transfer {
  hash: string; from: string; to: string | null; category: string; blockNum: string; uniqueId: string;
  rawContract: { value: string | null; address: string | null; decimal: string | null };
  asset: string | null; metadata?: { blockTimestamp?: string };
}

export function alchemyToRows(chain: string, transfers: Transfer[]): RawRow[] {
  return transfers.map((t) => {
    const ts = t.metadata?.blockTimestamp ? new Date(t.metadata.blockTimestamp) : new Date(0);
    const value = t.rawContract.value ? BigInt(t.rawContract.value).toString() : "0";
    const decimals = t.rawContract.decimal ? String(parseInt(t.rawContract.decimal, 16)) : "18";
    const base = {
      hash: t.hash.toLowerCase(), from: (t.from ?? "").toLowerCase(), to: (t.to ?? "").toLowerCase(), value,
      timeStamp: String(Math.floor(ts.getTime() / 1000)), blockNumber: String(parseInt(t.blockNum, 16)), isError: "0",
    };
    if (t.category === "erc20") {
      return {
        chain, txHash: base.hash, timestamp: ts, payloadKind: `token:${t.uniqueId}`,
        payload: { ...base, contractAddress: (t.rawContract.address ?? "").toLowerCase(), tokenDecimal: decimals, tokenSymbol: t.asset ?? "?", tokenName: t.asset ?? "" },
      };
    }
    return { chain, txHash: base.hash, timestamp: ts, payloadKind: t.category === "internal" ? `internal:${t.uniqueId}` : "normal", payload: base };
  });
}

export class AlchemyProvider implements EvmProvider {
  async fetchPage(chain: string, address: string, cursor: EvmCursor, deadline: number): Promise<FetchPage<EvmCursor>> {
    const network = NETWORK[chain];
    if (!network || !env.alchemyKey) throw new ProviderError(`Alchemy is not configured for ${chain}`, false);
    const direction = cursor.direction ?? "from";
    const params: Record<string, unknown> = {
      fromBlock: "0x0", toBlock: "latest", category: ["external", "internal", "erc20"], withMetadata: true,
      excludeZeroValue: false, maxCount: "0x3e8", order: "asc",
      ...(direction === "from" ? { fromAddress: address } : { toAddress: address }),
      ...(cursor.pageKey ? { pageKey: cursor.pageKey } : {}),
    };
    const body = await fetchJson<{ result?: { transfers: Transfer[]; pageKey?: string }; error?: { message: string } }>(
      `https://${network}.g.alchemy.com/v2/${env.alchemyKey}`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: 1, jsonrpc: "2.0", method: "alchemy_getAssetTransfers", params: [params] }), limiter, deadline },
    );
    if (body.error) throw new ProviderError(`Alchemy: ${body.error.message}`, false);
    const rows = alchemyToRows(chain, body.result?.transfers ?? []);
    if (body.result?.pageKey) return { rows, cursor: { direction, pageKey: body.result.pageKey }, done: false };
    if (direction === "from") return { rows, cursor: { direction: "to" }, done: false };
    return { rows, cursor: { direction: "to" }, done: true };
  }
}
