/**
 * Etherscan API V2: one key, chain chosen with `chainid`.
 * Docs: https://docs.etherscan.io/ (base URL https://api.etherscan.io/v2/api).
 * Free plan: 3 calls/second; Ethereum, Polygon and Arbitrum are free, Base and OP Mainnet need a paid plan
 * (https://docs.etherscan.io/supported-chains). Use Alchemy for those chains if your plan does not cover them.
 */
import { CHAIN_INFO, type Chain } from "@/config/app";
import { env } from "@/config/env";
import { fetchJson, ProviderError, RateLimiter } from "./http";
import type { EvmCursor, EvmProvider, FetchPage, RawRow } from "./types";

const BASE = "https://api.etherscan.io/v2/api";
const OFFSET = 1000;
const ENDPOINTS = ["normal", "token", "internal"] as const;
const ACTION: Record<(typeof ENDPOINTS)[number], string> = { normal: "txlist", token: "tokentx", internal: "txlistinternal" };

let limiter: RateLimiter | null = null;
const getLimiter = () => (limiter ??= new RateLimiter(env.etherscanRps));

type EtherscanResp = { status: string; message: string; result: unknown };
const rateLimited = (b: unknown) => typeof (b as EtherscanResp)?.result === "string" && /rate limit/i.test((b as EtherscanResp).result as string);

export function etherscanUrl(params: Record<string, string | number>): string {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  q.set("apikey", env.etherscanKey);
  return `${BASE}?${q.toString()}`;
}

export function toRawRows(chain: string, endpoint: (typeof ENDPOINTS)[number], rows: Record<string, string>[]): RawRow[] {
  return rows.map((r, i) => ({
    chain,
    txHash: String(r.hash).toLowerCase(),
    timestamp: new Date(Number(r.timeStamp) * 1000),
    payloadKind: endpoint === "normal" ? "normal" : endpoint === "token" ? `token:${r.logIndex ?? i}` : `internal:${r.traceId ?? i}`,
    payload: r,
  }));
}

export class EtherscanProvider implements EvmProvider {
  async fetchPage(chain: string, address: string, cursor: EvmCursor, deadline: number): Promise<FetchPage<EvmCursor>> {
    const endpoint = cursor.endpoint ?? "normal";
    const startblock = cursor.startblock ?? 0;
    const chainId = CHAIN_INFO[chain as Chain]?.chainId;
    if (!chainId) throw new ProviderError(`Unsupported chain ${chain}`, false);
    const body = await fetchJson<EtherscanResp>(
      etherscanUrl({ chainid: chainId, module: "account", action: ACTION[endpoint], address, startblock, endblock: 99999999, page: 1, offset: OFFSET, sort: "asc" }),
      { limiter: getLimiter(), deadline, isRateLimited: rateLimited },
    );
    let result: Record<string, string>[] = [];
    if (Array.isArray(body.result)) result = body.result as Record<string, string>[];
    else if (body.status !== "0" || !/no transactions/i.test(body.message)) {
      if (typeof body.result === "string" && /invalid api key|not supported|upgrade/i.test(body.result)) {
        throw new ProviderError(`Etherscan: ${body.result}`, false);
      }
    }
    const rows = toRawRows(chain, endpoint, result);
    if (result.length >= OFFSET) {
      // Continue from the last block. Rows from that block come back again and are de-duplicated on insert.
      const lastBlock = Number(result[result.length - 1]!.blockNumber);
      const next = lastBlock === startblock ? lastBlock + 1 : lastBlock;
      return { rows, cursor: { endpoint, startblock: next }, done: false };
    }
    const idx = ENDPOINTS.indexOf(endpoint);
    if (idx < ENDPOINTS.length - 1) return { rows, cursor: { endpoint: ENDPOINTS[idx + 1], startblock: 0 }, done: false };
    return { rows, cursor: { endpoint, startblock: 0 }, done: true };
  }
}

export async function etherscanContractName(chain: string, address: string, deadline: number): Promise<string | null> {
  const chainId = CHAIN_INFO[chain as Chain]?.chainId;
  if (!chainId || !env.etherscanKey) return null;
  const body = await fetchJson<EtherscanResp>(etherscanUrl({ chainid: chainId, module: "contract", action: "getsourcecode", address }), {
    limiter: getLimiter(), deadline, isRateLimited: rateLimited,
  });
  const r = Array.isArray(body.result) ? (body.result[0] as { ContractName?: string }) : null;
  return r?.ContractName || null;
}
