import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeEvm } from "@/lib/normalize/evm";
import { normalizeSolana } from "@/lib/normalize/solana";
import { normalizeCsv } from "@/lib/normalize/csv";
import { toRawRows } from "@/lib/providers/etherscan";
import { heliusToRows } from "@/lib/providers/helius";
import { parseCoinbaseCsv } from "@/lib/ingest/csv/coinbase";
import { parseGenericCsv } from "@/lib/ingest/csv/generic";
import { CsvFormatError, GENERIC_TEMPLATE } from "@/lib/ingest/csv/types";
import { matchExchangeTransfers } from "@/lib/classify/match";
import { D } from "@/lib/util/decimal";
import type { ClassifyTx } from "@/lib/classify/types";

const ME = "0xa11ce0000000000000000000000000000000000a";
const ROUTER = "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad";
const USDC = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const own = new Map([[`ethereum:${ME}`, "src1"]]);

describe("EVM grouping (BUILD_SPEC 18.3)", () => {
  it("groups normal + token + internal rows into one transaction with legs and fee", () => {
    const hash = "0x" + "ab".repeat(32);
    const rows = [
      ...toRawRows("ethereum", "normal", [{ hash, timeStamp: "1738594800", from: ME, to: ROUTER, value: "500000000000000000", gasUsed: "150000", gasPrice: "20000000000", isError: "0", input: "0x3593564c00", blockNumber: "1" }]),
      ...toRawRows("ethereum", "token", [{ hash, timeStamp: "1738594800", from: ROUTER, to: ME, value: "1399120000", contractAddress: USDC, tokenDecimal: "6", tokenSymbol: "USDC", tokenName: "USD Coin", logIndex: "4", blockNumber: "1" }]),
      ...toRawRows("ethereum", "internal", [{ hash, timeStamp: "1738594800", from: ROUTER, to: ME, value: "1000000000000000", isError: "0", traceId: "0_1", blockNumber: "1" }]),
    ];
    const [tx, ...rest] = normalizeEvm(rows, own);
    expect(rest).toHaveLength(0);
    expect(tx!.movements.map((m) => `${m.direction}:${m.symbol}:${m.amount}`).sort()).toEqual(["in:ETH:0.001", "in:USDC:1399.12", "out:ETH:0.5"]);
    expect(tx!.feeAmount).toBe("0.003");
    expect(tx!.feePaidBySourceId).toBe("src1");
    expect(tx!.methodName).toBe("execute");
    expect(tx!.movements.find((m) => m.symbol === "USDC")!.assetKey).toBe(`erc20:ethereum:${USDC}`);
  });

  it("synthesizes the WETH leg for a deposit() wrap", () => {
    const weth = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
    const rows = toRawRows("ethereum", "normal", [{ hash: "0x01", timeStamp: "1740000000", from: ME, to: weth, value: "200000000000000000", gasUsed: "45000", gasPrice: "1", isError: "0", input: "0xd0e30db0", blockNumber: "2" }]);
    const [tx] = normalizeEvm(rows, own);
    expect(tx!.movements.map((m) => `${m.direction}:${m.symbol}`).sort()).toEqual(["in:WETH", "out:ETH"]);
  });

  it("failed transactions keep only the fee", () => {
    const rows = toRawRows("ethereum", "normal", [{ hash: "0x02", timeStamp: "1740000000", from: ME, to: ROUTER, value: "1000000000000000000", gasUsed: "21000", gasPrice: "1000000000", isError: "1", input: "0x", blockNumber: "3" }]);
    const [tx] = normalizeEvm(rows, own);
    expect(tx!.movements).toHaveLength(0);
    expect(tx!.meta.failed).toBe(true);
    expect(tx!.feeAmount).toBe("0.000021");
  });
});

describe("Solana (BUILD_SPEC 18.3)", () => {
  it("turns a parsed transaction into legs", () => {
    const P = "PhantomDemoWa11et1111111111111111111111111";
    const rows = heliusToRows([{
      signature: "sig1", timestamp: 1752156000, type: "SWAP", source: "JUPITER", fee: 5000, feePayer: P,
      nativeTransfers: [{ fromUserAccount: P, toUserAccount: "Poo1", amount: 4000000000 }],
      tokenTransfers: [{ fromUserAccount: "Poo1", toUserAccount: P, mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", tokenAmount: 600.5 }],
      instructions: [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }],
    }]);
    const [tx] = normalizeSolana(rows, new Map([[`solana:${P}`, "s"]]));
    expect(tx!.movements.map((m) => `${m.direction}:${m.symbol}:${m.amount}`)).toEqual(["out:SOL:4", "in:USDC:600.5"]);
    expect(tx!.feeAmount).toBe("0.000005");
    expect(tx!.meta.programIds).toContain("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4");
  });
});

describe("CSV parsers (BUILD_SPEC 18.3)", () => {
  it("Coinbase fixture maps to the generic types", () => {
    const rows = parseCoinbaseCsv(fs.readFileSync("fixtures/csv/coinbase_demo.csv", "utf8"));
    expect(rows.map((r) => r.type)).toEqual(["buy", "withdrawal", "sell", "buy", "withdrawal", "income", "buy", "withdrawal"]);
    expect(rows[0]!).toMatchObject({ asset: "ETH", amount: "3", quoteAsset: "USD", quoteAmount: "7200", feeAmount: "29.99" });
    expect(rows[1]!.counterparty).toBe(ME);
    expect(rows[7]!).toMatchObject({ asset: "BTC", amount: "0.05", counterparty: "bc1qvfshx6tnv3jk6mmrdakxgum5daexzem9cv7eq6" });
    expect(rows[5]!.subtype).toBe("staking");
  });

  it("Coinbase Convert uses the note for what was received", () => {
    const rows = parseCoinbaseCsv("Timestamp,Transaction Type,Asset,Quantity Transacted,Spot Price Currency,Spot Price at Transaction,Subtotal,Total (inclusive of fees and/or spread),Fees and/or Spread,Notes\n2025-01-01T00:00:00Z,Convert,ETH,0.5,USD,3000,1500,1500,0,\"Converted 0.5 ETH to 1,495.10 USDC\"");
    expect(rows[0]).toMatchObject({ type: "trade", asset: "USDC", amount: "1495.10", quoteAsset: "ETH", quoteAmount: "0.5" });
  });

  it("unknown header gives a helpful error listing the columns", () => {
    expect(() => parseCoinbaseCsv("Date,What,Qty\n2025-01-01,Buy,1")).toThrow(CsvFormatError);
    expect(() => parseCoinbaseCsv("Date,What,Qty\n2025-01-01,Buy,1")).toThrow(/Found: Date, What, Qty/);
    expect(() => parseGenericCsv("a,b\n1,2")).toThrow(/Missing columns/);
  });

  it("generic template parses and normalizes with USD legs", () => {
    const rows = parseGenericCsv(GENERIC_TEMPLATE);
    const txs = normalizeCsv(rows, "cb");
    expect(txs).toHaveLength(4);
    expect(txs[0]!.movements.map((m) => `${m.direction}:${m.assetKey}`)).toEqual(["in:native:ethereum", "out:fiat:usd"]);
    expect(txs[0]!.movements[0]!.presetValueUsd).toBe("4200");
    expect(txs[0]!.feeValueUsd).toBe("4.99");
  });
});

describe("exchange <-> wallet matching (BUILD_SPEC 18.3)", () => {
  const mk = (id: string, chain: string, dir: "in" | "out", amt: string, ts: string, extra: Partial<ClassifyTx> = {}): ClassifyTx => ({
    id, chain, txHash: id, timestamp: new Date(ts), fromAddress: null, toAddress: null, methodName: null, methodSig: null, contractName: null,
    feeAmount: null, feePaidBySourceId: null, meta: chain.startsWith("exchange") ? { csvType: dir === "out" ? "withdrawal" : "deposit" } : {},
    movements: [{ id: id + "m", sourceId: "s", direction: dir, assetKey: "native:ethereum", symbol: "ETH", amount: new D(amt), valueUsd: null, priceSource: null, counterparty: "0xdead" }],
    ...extra,
  });
  it("matches by amount and time window", () => {
    const p = matchExchangeTransfers([mk("w", "exchange:x", "out", "1", "2025-01-01T00:00:00Z"), mk("r", "ethereum", "in", "0.995", "2025-01-01T05:00:00Z")], new Map());
    expect(p.get("w")).toMatchObject({ pairTransactionId: "r", hashMatch: false });
  });
  it("matches by hash even outside the window", () => {
    const p = matchExchangeTransfers([
      mk("w", "exchange:x", "out", "1", "2025-01-01T00:00:00Z", { meta: { csvType: "withdrawal", externalHash: "0xfeed" } }),
      mk("r", "ethereum", "in", "0.5", "2025-01-03T00:00:00Z", { txHash: "0xfeed" }),
    ], new Map());
    expect(p.get("r")).toMatchObject({ pairTransactionId: "w", hashMatch: true });
  });
  it("matches an on-chain send to an exchange deposit", () => {
    const p = matchExchangeTransfers([mk("s", "ethereum", "out", "2", "2025-01-01T00:00:00Z"), mk("d", "exchange:x", "in", "1.999", "2025-01-01T01:00:00Z")], new Map());
    expect(p.get("s")?.pairTransactionId).toBe("d");
  });
});
