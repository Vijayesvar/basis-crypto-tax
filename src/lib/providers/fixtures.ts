/** Fixture-backed adapters for Demo Mode (MOCK_PROVIDERS=true or a demo workspace). No network calls. */
import fs from "node:fs";
import path from "node:path";
import { toRawRows } from "./etherscan";
import { esploraToRows, type EsploraTx } from "./esplora";
import { heliusToRows } from "./helius";
import type { BitcoinCursor, BitcoinProvider, EvmCursor, EvmProvider, FetchPage, LlmBatchItem, LlmClassifier, PriceProvider, PriceQuery, SolanaCursor, SolanaProvider } from "./types";

const FIXTURES = path.resolve(process.cwd(), "fixtures");

function readJson<T>(rel: string, fallback: T): T {
  const p = path.join(FIXTURES, rel);
  if (!fs.existsSync(p)) return fallback;
  return JSON.parse(fs.readFileSync(p, "utf8")) as T;
}

export class FixtureEvmProvider implements EvmProvider {
  async fetchPage(chain: string, address: string, cursor: EvmCursor): Promise<FetchPage<EvmCursor>> {
    const data = readJson<Record<string, Record<string, string>[]>>(`evm/${chain}/${address.toLowerCase()}.json`, {});
    const endpoint = cursor.endpoint ?? "normal";
    const rows = toRawRows(chain, endpoint, data[endpoint] ?? []);
    const order = ["normal", "token", "internal"] as const;
    const idx = order.indexOf(endpoint);
    if (idx < order.length - 1) return { rows, cursor: { endpoint: order[idx + 1] }, done: false };
    return { rows, cursor: { endpoint }, done: true };
  }
}

export class FixtureSolanaProvider implements SolanaProvider {
  async fetchPage(address: string): Promise<FetchPage<SolanaCursor>> {
    const data = readJson<Record<string, unknown>[]>(`solana/${address}.json`, []);
    return { rows: heliusToRows(data), cursor: {}, done: true };
  }
}

export class FixtureBitcoinProvider implements BitcoinProvider {
  async fetchPage(address: string): Promise<FetchPage<BitcoinCursor>> {
    const data = readJson<EsploraTx[]>(`bitcoin/${address}.json`, []);
    return { rows: esploraToRows(data), cursor: {}, done: true };
  }
}

export class FixturePriceProvider implements PriceProvider {
  private series = readJson<Record<string, [number, string][]>>("prices/demo.json", {});
  async getPrices(queries: PriceQuery[]): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const q of queries) {
      const pts = this.series[q.coinId];
      if (!pts?.length) continue;
      let best: [number, string] | null = null;
      for (const p of pts) if (!best || Math.abs(p[0] - q.timestamp) < Math.abs(best[0] - q.timestamp)) best = p;
      if (best && Math.abs(best[0] - q.timestamp) <= 24 * 3600) out[`${q.coinId}@${q.timestamp}`] = best[1];
    }
    return out;
  }
}

interface FixtureLlmResult { category: string; confidence: number; rationale: string; questionForUser?: string }

/** Recorded model responses keyed by tx hash, so the demo shows "Decided by AI" rows without an API key. */
export class FixtureLlmClassifier implements LlmClassifier {
  readonly name = "fixture";
  calls = 0;
  private recorded = readJson<Record<string, FixtureLlmResult>>("llm/demo.json", {});
  async classify(items: LlmBatchItem[]): Promise<unknown> {
    this.calls += 1;
    return {
      results: items.map((i) => {
        const r = this.recorded[i.txHash.toLowerCase()] ?? this.recorded[i.txHash];
        return r
          ? { txRef: i.txRef, ...r }
          : { txRef: i.txRef, category: "unknown", confidence: 0.3, rationale: "This transaction doesn't match a pattern the demo recognizes.", questionForUser: "What was this transaction?" };
      }),
    };
  }
}
