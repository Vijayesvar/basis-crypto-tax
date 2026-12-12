/**
 * DeFiLlama coins API (free, no key):
 *   GET https://coins.llama.fi/prices/historical/{unixTimestamp}/{coins}?searchWidth=24h
 * Response: { coins: { "<coinId>": { price, symbol, timestamp, confidence } } }
 * Note: the docs page refused automated fetches at build time, so the response shape here follows the
 * public endpoint as commonly used; the recorded-response unit test pins it.
 */
import { fetchJson, RateLimiter } from "./http";
import type { PriceProvider, PriceQuery } from "./types";

const limiter = new RateLimiter(5);
const BATCH = 50;

export class DefiLlamaProvider implements PriceProvider {
  async getPrices(queries: PriceQuery[], deadline: number): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const byTs = new Map<number, string[]>();
    for (const q of queries) {
      if (!byTs.has(q.timestamp)) byTs.set(q.timestamp, []);
      byTs.get(q.timestamp)!.push(q.coinId);
    }
    for (const [ts, coins] of byTs) {
      for (let i = 0; i < coins.length; i += BATCH) {
        if (Date.now() > deadline) return out;
        const chunk = [...new Set(coins.slice(i, i + BATCH))];
        const body = await fetchJson<{ coins: Record<string, { price: number | string }> }>(
          `https://coins.llama.fi/prices/historical/${ts}/${chunk.map(encodeURIComponent).join(",")}?searchWidth=24h`,
          { limiter, deadline },
        );
        Object.assign(out, parseLlama(body, ts));
      }
    }
    return out;
  }
}

/** Prices arrive as JSON numbers; convert through their string form so no float math touches them. */
export function parseLlama(body: { coins?: Record<string, { price: number | string }> }, ts: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [coin, v] of Object.entries(body.coins ?? {})) {
    if (v && v.price !== undefined && v.price !== null) out[`${coin}@${ts}`] = String(v.price);
  }
  return out;
}
