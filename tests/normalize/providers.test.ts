import { afterEach, describe, expect, it, vi } from "vitest";
import { EtherscanProvider } from "@/lib/providers/etherscan";
import { HeliusProvider } from "@/lib/providers/helius";
import { DefiLlamaProvider, parseLlama } from "@/lib/providers/defillama";
import { alchemyToRows } from "@/lib/providers/alchemy";
import { FixtureEvmProvider } from "@/lib/providers/fixtures";

// Recorded responses: no live calls in tests.
function mockFetch(responses: unknown[]) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(String(url));
    const body = responses.shift();
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
  return urls;
}
afterEach(() => vi.unstubAllGlobals());

describe("real adapters against recorded responses", () => {
  it("Etherscan V2 pages through txlist, tokentx and txlistinternal", async () => {
    process.env.ETHERSCAN_API_KEY = "test";
    const urls = mockFetch([
      { status: "1", message: "OK", result: [{ hash: "0xAA", timeStamp: "1700000000", blockNumber: "5", from: "0x1", to: "0x2", value: "1" }] },
      { status: "0", message: "No transactions found", result: [] },
      { status: "0", message: "Max rate limit reached", result: "Max rate limit reached" },
      { status: "1", message: "OK", result: [{ hash: "0xbb", timeStamp: "1700000001", blockNumber: "6", from: "0x1", to: "0x2", value: "2", traceId: "0" }] },
    ]);
    const p = new EtherscanProvider();
    const d = Date.now() + 20000;
    const a = await p.fetchPage("base", "0xme", {}, d);
    expect(a.rows[0]!.txHash).toBe("0xaa");
    expect(a.cursor.endpoint).toBe("token");
    expect(urls[0]).toContain("chainid=8453");
    expect(urls[0]).toContain("action=txlist");
    const b = await p.fetchPage("base", "0xme", a.cursor, d);
    expect(b.rows).toHaveLength(0);
    const c = await p.fetchPage("base", "0xme", b.cursor, d);
    expect(c.done).toBe(true);
    expect(c.rows[0]!.payloadKind).toBe("internal:0");
    expect(urls.length).toBe(4); // the rate-limited reply was retried
  });

  it("Helius paginates with before-signature", async () => {
    process.env.HELIUS_API_KEY = "k";
    const page = Array.from({ length: 100 }, (_, i) => ({ signature: `s${i}`, timestamp: 1700000000 - i }));
    const urls = mockFetch([page, [{ signature: "last", timestamp: 1 }]]);
    const p = new HeliusProvider();
    const a = await p.fetchPage("Addr", {}, Date.now() + 10000);
    expect(a.done).toBe(false);
    expect(a.cursor.before).toBe("s99");
    const b = await p.fetchPage("Addr", a.cursor, Date.now() + 10000);
    expect(b.done).toBe(true);
    expect(urls[1]).toContain("before-signature=s99");
    expect(urls[0]).toContain("/v0/addresses/Addr/transactions");
  });

  it("DeFiLlama historical prices parse to strings and batch by timestamp", async () => {
    const urls = mockFetch([{ coins: { "coingecko:ethereum": { price: 3012.45, symbol: "ETH", timestamp: 1700000000, confidence: 0.99 } } }]);
    const r = await new DefiLlamaProvider().getPrices([{ coinId: "coingecko:ethereum", timestamp: 1700000000 }, { coinId: "ethereum:0xabc", timestamp: 1700000000 }], Date.now() + 5000);
    expect(r["coingecko:ethereum@1700000000"]).toBe("3012.45");
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("/prices/historical/1700000000/coingecko%3Aethereum,ethereum%3A0xabc");
    expect(parseLlama({ coins: {} }, 1)).toEqual({});
  });

  it("Alchemy transfers convert to the Etherscan row shape", () => {
    const rows = alchemyToRows("base", [{
      hash: "0xAB", from: "0x1", to: "0x2", category: "erc20", blockNum: "0x10", uniqueId: "0xab:log:3",
      rawContract: { value: "0x0f4240", address: "0xUSDC", decimal: "0x6" }, asset: "USDC", metadata: { blockTimestamp: "2025-01-01T00:00:00.000Z" },
    }]);
    expect(rows[0]!.payloadKind).toBe("token:0xab:log:3");
    expect(rows[0]!.payload).toMatchObject({ value: "1000000", tokenDecimal: "6", contractAddress: "0xusdc" });
  });

  it("fixture adapter returns the demo data", async () => {
    const p = new FixtureEvmProvider();
    const a = await p.fetchPage("ethereum", "0xa11ce0000000000000000000000000000000000a", {});
    expect(a.rows.length).toBeGreaterThan(5);
  });
});
