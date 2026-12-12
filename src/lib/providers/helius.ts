/**
 * Helius Enhanced Transactions API: parsed history by address.
 * Docs: https://www.helius.dev/docs/api-reference/enhanced-transactions/gettransactionsbyaddress
 *   GET /v0/addresses/{address}/transactions, params `before-signature`, `limit` (1 to 100).
 * Helius marks this API as legacy but working; the host is configurable via HELIUS_BASE_URL
 * (default https://api-mainnet.helius-rpc.com) and the key goes in `api-key`.
 */
import { env } from "@/config/env";
import { fetchJson, RateLimiter } from "./http";
import type { FetchPage, RawRow, SolanaCursor, SolanaProvider } from "./types";

const LIMIT = 100;
const limiter = new RateLimiter(5);

export function heliusToRows(txs: Record<string, unknown>[]): RawRow[] {
  return txs.map((t) => ({
    chain: "solana",
    txHash: String(t.signature),
    timestamp: new Date(Number(t.timestamp) * 1000),
    payloadKind: "helius",
    payload: t,
  }));
}

export class HeliusProvider implements SolanaProvider {
  async fetchPage(address: string, cursor: SolanaCursor, deadline: number): Promise<FetchPage<SolanaCursor>> {
    const q = new URLSearchParams({ "api-key": env.heliusKey, limit: String(LIMIT) });
    if (cursor.before) q.set("before-signature", cursor.before);
    const txs = await fetchJson<Record<string, unknown>[]>(`${env.heliusBaseUrl}/v0/addresses/${address}/transactions?${q}`, { limiter, deadline });
    const rows = heliusToRows(Array.isArray(txs) ? txs : []);
    const last = rows[rows.length - 1];
    if (rows.length < LIMIT || !last) return { rows, cursor: {}, done: true };
    return { rows, cursor: { before: last.txHash }, done: false };
  }
}
