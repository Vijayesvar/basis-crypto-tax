import { describe, expect, it } from "vitest";
import { checkManualBasis } from "@/lib/tax/manualBasis";
import { form8949Csv, form8949Lines, incomeCsv, auditCsv } from "@/lib/tax/reports";
import { D } from "@/lib/util/decimal";
import type { DisposalEvent } from "@/lib/tax/types";

const SALE = new Date("2025-06-12T15:00:00Z");

describe("missing-basis answers", () => {
  it("rejects a purchase date after the sale", () => {
    const r = checkManualBasis({ date: "2025-07-01", usd: "1200" }, SALE, "UTC");
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.field).toBe("date"); expect(r.message).toContain("12 Jun 2025"); }
  });
  it("rejects negative, zero and malformed amounts", () => {
    for (const usd of ["-5", "0", "0.00", "abc", ""]) expect(checkManualBasis({ date: "2024-06-01", usd }, SALE, "UTC").ok).toBe(false);
  });
  it("rejects dates before Bitcoin existed and impossible dates", () => {
    expect(checkManualBasis({ date: "2008-12-31", usd: "1" }, SALE, "UTC").ok).toBe(false);
    expect(checkManualBasis({ date: "2024-13-40", usd: "1" }, SALE, "UTC").ok).toBe(false);
  });
  it("accepts an earlier date at the start of that day in the workspace time zone", () => {
    const r = checkManualBasis({ date: "2024-06-01", usd: "1200" }, SALE, "America/New_York");
    expect(r.ok && r.acquiredAt.toISOString()).toBe("2024-06-01T04:00:00.000Z");
  });
  it("places a same-day purchase just before the sale", () => {
    const r = checkManualBasis({ date: "2025-06-12", usd: "1200" }, SALE, "UTC");
    expect(r.ok && r.acquiredAt.getTime() < SALE.getTime()).toBe(true);
  });
});

function disposal(over: Partial<DisposalEvent>): DisposalEvent {
  return {
    kind: "disposal", transactionId: "t1", sourceId: "s1", assetKey: "native:ethereum", symbol: "ETH", amount: new D("0.001"),
    acquiredAt: new Date("2025-01-01T00:00:00Z"), disposedAt: new Date("2025-03-01T10:00:00Z"), proceedsUsd: new D("1"), costBasisUsd: new D("0.5"),
    gainUsd: new D("0.5"), term: "short", lotId: "l", basisUnknown: false, isFee: false, ...over,
  };
}
const ctx = (over = {}) => ({ draft: true, timezone: "UTC", walletLabel: () => "MetaMask", txHash: (id: string) => `0x${id}`, ...over });

describe("Form 8949 CSV", () => {
  const events = [
    disposal({ transactionId: "big", amount: new D("1"), proceedsUsd: new D("3000"), costBasisUsd: new D("2000"), gainUsd: new D("1000"), disposedAt: new Date("2025-02-01T00:00:00Z") }),
    disposal({ transactionId: "f1", isFee: true, proceedsUsd: new D("0.48"), costBasisUsd: new D("0.30"), gainUsd: new D("0.18") }),
    disposal({ transactionId: "f2", isFee: true, proceedsUsd: new D("0.79"), costBasisUsd: new D("0.50"), gainUsd: new D("0.29"), acquiredAt: new Date("2025-01-05T00:00:00Z") }),
    disposal({ transactionId: "zero", isFee: true, proceedsUsd: new D("0.001"), costBasisUsd: new D("0.002"), gainUsd: new D("-0.001") }),
    disposal({ transactionId: "h", proceedsUsd: new D("100"), costBasisUsd: new D("0"), gainUsd: new D("100"), disposedAt: new Date("2025-06-12T00:00:00Z") }),
  ];
  const reportingFor = (id: string) => (id === "h" ? "basis_not_reported" as const : undefined);

  it("starts with the header row and puts the notes at the end", () => {
    const csv = form8949Csv(events, ctx({ reportingFor }));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toMatch(/^Part,Box,Description/);
    expect(lines.at(-1)).toContain("DRAFT");
    expect(lines[1]!.endsWith(",DRAFT")).toBe(true);
    expect(incomeCsv([], ctx()).startsWith("Date,")).toBe(true);
    expect(auditCsv([], false).startsWith("Date,")).toBe(true);
    expect(auditCsv([], false)).not.toContain("DRAFT");
  });

  it("drops lines that are zero on both sides and sorts by box", () => {
    const lines = form8949Lines(events, ctx({ reportingFor }));
    expect(lines.some((l) => l.txHash === "0xzero")).toBe(false);
    expect(lines[0]!.box).toBe("H");
    expect(lines.slice(1).every((l) => l.box === "I")).toBe(true);
  });

  it("combines fee lines per wallet and day only when asked, without changing totals", () => {
    const separate = form8949Lines(events, ctx());
    const combined = form8949Lines(events, ctx({ combineFees: true }));
    expect(separate.filter((l) => l.description.includes("network fee"))).toHaveLength(2);
    const fee = combined.filter((l) => l.description.includes("network fee"));
    expect(fee).toHaveLength(1);
    expect(fee[0]!.description).toContain("2 combined");
    expect(fee[0]!.acquired).toBe("VARIOUS");
    const sum = (ls: typeof combined) => ls.reduce((a, l) => a.plus(l.gain), new D(0)).toFixed(2);
    expect(sum(combined)).toBe(sum(separate));
  });
});
