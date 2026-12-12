import { describe, expect, it } from "vitest";
import { runRules } from "@/lib/classify/rules";
import { buildPairs } from "@/lib/classify";
import { A, ACROSS, B, STETH, UNI, WETH, X, ctx, ctx_tx } from "./helpers";

const ETH = "native:ethereum";
const USDC = "erc20:ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const USDC_BASE = "erc20:base:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";

function expectRule(r: ReturnType<typeof runRules>, id: string, category: string) {
  expect(r).not.toBeNull();
  expect(r!.ruleId).toBe(id);
  expect(r!.category).toBe(category);
  expect(r!.rationale.length).toBeGreaterThan(10);
}

describe("rules engine R1 to R12 (BUILD_SPEC 18.2)", () => {
  it("R1 own to own in the same tx", () => {
    const t = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: B }, { dir: "in", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: A, src: "sB" }]);
    const r = runRules(t, ctx());
    expectRule(r, "R1", "self_transfer");
    expect(r!.rationale).toContain("MetaMask");
    expect(r!.rationale).toContain("Ledger");
  });

  it("R2 spam by name and by fan-out", () => {
    const byName = ctx_tx([{ dir: "in", asset: "erc20:ethereum:0x01", sym: "GIFT", amt: "100", cp: X }], { meta: { tokenNames: { "erc20:ethereum:0x01": "Visit claim-now.xyz" } } });
    expectRule(runRules(byName, ctx()), "R2", "spam");
    const fan = ctx_tx([{ dir: "in", asset: "erc20:ethereum:0x02", sym: "ZZZ", amt: "1", cp: X }], { meta: { recipientCounts: { "erc20:ethereum:0x02": 25 } } });
    expectRule(runRules(fan, ctx()), "R2", "spam");
  });

  it("R3 exchange withdrawal matched by amount and time, and by hash", () => {
    const ex = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", src: "sCB" }], { chain: "exchange:sCB", meta: { csvType: "withdrawal" }, timestamp: new Date("2025-03-01T10:00:00Z") });
    const chainIn = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "0.995", usd: "3000", cp: X }], { timestamp: new Date("2025-03-01T12:00:00Z") });
    const c = ctx();
    c.pairs = buildPairs([ex, chainIn], c);
    expectRule(runRules(ex, c), "R3", "self_transfer");
    expect(runRules(chainIn, c)!.confidence).toBe(0.97);

    const ex2 = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", src: "sCB" }], { chain: "exchange:sCB", meta: { csvType: "withdrawal", externalHash: "0xabc" } });
    const in2 = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "0.5", usd: "1500", cp: X }], { txHash: "0xabc", timestamp: new Date("2025-03-03T00:00:00Z") });
    const c2 = ctx();
    c2.pairs = buildPairs([ex2, in2], c2);
    expect(runRules(in2, c2)!.confidence).toBe(0.99);
  });

  it("R3 rejects amounts more than 1% apart or more than 6 hours apart", () => {
    const ex = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", src: "sCB" }], { chain: "exchange:sCB", meta: { csvType: "withdrawal" } });
    const far = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: X }], { timestamp: new Date("2025-03-01T07:00:00Z") });
    const off = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "0.95", usd: "3000", cp: X }]);
    const c = ctx();
    expect(buildPairs([ex, far, off], c).size).toBe(0);
  });

  it("R4 bridge out matched to an in on another chain", () => {
    const out = ctx_tx([{ dir: "out", asset: USDC, sym: "USDC", amt: "1000", usd: "1000", cp: ACROSS }], { toAddress: ACROSS });
    const inn = ctx_tx([{ dir: "in", asset: USDC_BASE, sym: "USDC", amt: "998", usd: "998", cp: X, src: "sAbase" }], { chain: "base", timestamp: new Date("2025-03-01T00:30:00Z") });
    const c = ctx();
    c.pairs = buildPairs([out, inn], c);
    expectRule(runRules(out, c), "R4", "self_transfer");
    expectRule(runRules(inn, c), "R4", "self_transfer");
  });

  it("R5 wrap ETH to WETH", () => {
    const t = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: WETH }, { dir: "in", asset: `erc20:ethereum:${WETH}`, sym: "WETH", amt: "1", usd: "3000", cp: WETH }], { toAddress: WETH });
    expectRule(runRules(t, ctx()), "R5", "wrap");
  });

  it("R6 CSV rows", () => {
    const buy = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "1", usd: "2000", src: "sCB" }, { dir: "out", asset: "fiat:usd", sym: "USD", amt: "2000", src: "sCB" }], { chain: "exchange:sCB", meta: { csvType: "buy" } });
    expectRule(runRules(buy, ctx()), "R6", "buy");
    const inc = ctx_tx([{ dir: "in", asset: ETH, sym: "ETH", amt: "0.01", usd: "20", src: "sCB" }], { chain: "exchange:sCB", meta: { csvType: "income", csvSubtype: "staking" } });
    expectRule(runRules(inc, ctx()), "R6", "income_staking");
  });

  it("R7 swap through a known DEX", () => {
    const t = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: UNI }, { dir: "in", asset: USDC, sym: "USDC", amt: "3000", usd: "3000", cp: UNI }], { toAddress: UNI });
    const r = runRules(t, ctx());
    expectRule(r, "R7", "swap");
    expect(r!.confidence).toBe(0.95);
  });

  it("R8 swap shape with an unknown counterparty", () => {
    const t = ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "1", usd: "3000", cp: X }, { dir: "in", asset: USDC, sym: "USDC", amt: "3000", usd: "3000", cp: X }], { toAddress: X });
    const r = runRules(t, ctx());
    expectRule(r, "R8", "swap");
    expect(r!.confidence).toBe(0.8);
  });

  it("R9 reward from a known staking distributor", () => {
    const t = ctx_tx([{ dir: "in", asset: `erc20:ethereum:${STETH}`, sym: "stETH", amt: "0.01", usd: "30", cp: STETH }]);
    expectRule(runRules(t, ctx()), "R9", "income_staking");
  });

  it("R10 unsolicited priced token", () => {
    const t = ctx_tx([{ dir: "in", asset: "erc20:ethereum:0x03", sym: "ARB", amt: "100", usd: "80", cp: X }]);
    const r = runRules(t, ctx());
    expectRule(r, "R10", "income_airdrop");
    expect(r!.confidence).toBe(0.7);
  });

  it("R11 gas only", () => {
    expectRule(runRules(ctx_tx([], { methodName: "approve" }), ctx()), "R11", "fee_only");
  });

  it("R12 out to a stranger becomes an outbound question", () => {
    const r = runRules(ctx_tx([{ dir: "out", asset: ETH, sym: "ETH", amt: "2", usd: "6000", cp: X }]), ctx());
    expectRule(r, "R12", "unknown");
    expect(r!.questionKind).toBe("outbound_unknown");
  });
});

describe("R14 staking deposits from the registry", () => {
  it("Lido stake is a rule match, not an AI guess", () => {
    const t = ctx_tx([
      { dir: "out", asset: ETH, sym: "ETH", amt: "0.3", usd: "750", cp: STETH },
      { dir: "in", asset: "erc20:ethereum:" + STETH, sym: "stETH", amt: "0.299999999999999999", usd: "750", cp: "0x0000000000000000000000000000000000000000" },
    ], { toAddress: STETH });
    const r = runRules(t, ctx());
    expectRule(r, "R14", "stake_deposit");
    expect(r!.rationale).toContain("Lido");
  });
});
