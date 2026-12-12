import { describe, expect, it } from "vitest";
import { txValueUsd } from "@/lib/services/workspace";
import { D } from "@/lib/util/decimal";

const m = (direction: "in" | "out", assetKey: string, v: string | null) => ({ direction, assetKey, valueUsd: v === null ? null : new D(v) });

describe("transaction USD value", () => {
  it("counts a swap once, using the outgoing side", () => {
    expect(txValueUsd([m("out", "native:ethereum", "1400.00"), m("in", "erc20:ethereum:usdc", "1399.12")]).toFixed(2)).toBe("1400.00");
  });
  it("counts a transfer between own wallets once", () => {
    expect(txValueUsd([m("out", "native:ethereum", "1000"), m("in", "native:ethereum", "1000")]).toFixed(2)).toBe("1000.00");
  });
  it("uses the incoming side for a purchase paid in dollars", () => {
    expect(txValueUsd([m("out", "fiat:usd", "500"), m("in", "native:ethereum", "500")]).toFixed(2)).toBe("500.00");
  });
});
