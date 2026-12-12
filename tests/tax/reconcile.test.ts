import { describe, expect, it } from "vitest";
import { D } from "@/lib/util/decimal";
import { parse1099Da, assetFromText } from "@/lib/ingest/form1099da";
import { reconcile1099Da } from "@/lib/tax/reconcile1099da";
import type { DisposalEvent } from "@/lib/tax/types";

const sale = (o: Partial<Pick<DisposalEvent, "sourceId" | "term" | "isFee">> & { transactionId: string; amount: string; proceeds: string; basis: string; date: string; symbol?: string }): DisposalEvent => ({
  kind: "disposal", transactionId: o.transactionId, sourceId: o.sourceId ?? "cb", assetKey: "x", symbol: o.symbol ?? "ETH", amount: new D(o.amount),
  acquiredAt: new Date("2024-01-01T00:00:00Z"), disposedAt: new Date(`${o.date}T15:00:00Z`), proceedsUsd: new D(o.proceeds), costBasisUsd: new D(o.basis),
  gainUsd: new D(o.proceeds).minus(o.basis), term: o.term ?? "short", lotId: "l", basisUnknown: false, isFee: o.isFee ?? false,
});

const FORM = `Description,Units,Date acquired,Date sold or disposed,Proceeds,Cost or other basis,Basis reported to IRS
Ethereum (ETH),1.5,,06/12/2025,3880.50,,No
Bitcoin (BTC),0.02,01/15/2025,03/02/2025,1900.00,1750.00,Yes
1000 USDC,1000,,04/01/2025,1000.00,1000.00,Yes
Solana (SOL),5,,05/05/2025,700.00,,No
Dogecoin,100,,05/06/2025,30.00,0,No`;

describe("Form 1099-DA reader", () => {
  it("reads lines, asset codes from descriptions, US dates and the reported flag", () => {
    const ls = parse1099Da(FORM);
    expect(ls.map((l) => l.asset)).toEqual(["ETH", "BTC", "USDC", "SOL", "DOGE"]);
    expect(ls[0]).toMatchObject({ units: "1.5", dateSold: "2025-06-12", proceeds: "3880.5", basis: null, basisReportedToIrs: false, dateAcquired: null });
    expect(ls[1]).toMatchObject({ basis: "1750", basisReportedToIrs: true, dateAcquired: "2025-01-15" });
    expect(assetFromText("btc", "")).toBe("BTC");
  });
  it("explains what's missing for a file that isn't a 1099-DA", () => {
    expect(() => parse1099Da("foo,bar\n1,2")).toThrow(/date sold/);
  });
});

describe("1099-DA reconciliation", () => {
  const lines = parse1099Da(FORM);
  const events = [
    // ETH sale drawn from two lots in one transaction; broker reported no basis
    sale({ transactionId: "t-eth", amount: "1", proceeds: "2587", basis: "2400", date: "2025-06-12" }),
    sale({ transactionId: "t-eth", amount: "0.5", proceeds: "1293.5", basis: "1200", date: "2025-06-12" }),
    // BTC: basis reported but ours differs
    sale({ transactionId: "t-btc", symbol: "BTC", amount: "0.02", proceeds: "1900", basis: "1600", date: "2025-03-02" }),
    // USDC: proceeds differ by more than $1
    sale({ transactionId: "t-usdc", symbol: "USDC", amount: "1000", proceeds: "998.5", basis: "1000", date: "2025-04-01" }),
    // DOGE matched, broker basis 0 vs ours 12 -> basis missing; one day off for time zones
    sale({ transactionId: "t-doge", symbol: "DOGE", amount: "100", proceeds: "30", basis: "12", date: "2025-05-07" }),
    // A Coinbase sale the form doesn't list, and a gas fee that must be ignored
    sale({ transactionId: "t-extra", symbol: "ETH", amount: "0.1", proceeds: "250", basis: "240", date: "2025-09-01" }),
    sale({ transactionId: "t-gas", amount: "0.001", proceeds: "2", basis: "1", date: "2025-06-12", isFee: true }),
    // Another wallet's sale is out of scope when the form is linked to one source
    sale({ transactionId: "t-other", sourceId: "ledger", symbol: "SOL", amount: "5", proceeds: "700", basis: "500", date: "2025-05-05" }),
  ];
  const r = reconcile1099Da(lines, events, { timezone: "UTC", sourceIds: ["cb"], taxYear: 2025 });
  const by = (a: string) => r.lines.find((l) => l.line.asset === a)!;

  it("sums lots in one transaction and flags missing broker basis with box H", () => {
    expect(by("ETH")).toMatchObject({ status: "basis_missing", reporting: "basis_not_reported", ours: { proceeds: "3880.50", basis: "3600.00", gain: "280.50" }, brokerGain: "3880.50", gainGap: "3600.00" });
  });
  it("flags differing basis, differing proceeds, zero basis and missing sales", () => {
    expect(by("BTC")).toMatchObject({ status: "basis_differs", reporting: "basis_reported" });
    expect(by("USDC").status).toBe("proceeds_differ");
    expect(by("DOGE")).toMatchObject({ status: "basis_missing", reporting: "basis_not_reported" });
    expect(by("SOL").status).toBe("not_found");
  });
  it("totals the overstatement and lists sales the form leaves out", () => {
    expect(r.totals).toMatchObject({ lines: 5, matched: 4, notFound: 1, needsAttention: 5 });
    // ETH 3600 + BTC (150-300 = -150) + USDC (0 - (-1.5) = 1.5) + DOGE (30-18 = 12)
    expect(r.totals.overstatement).toBe("3463.50");
    expect(r.unlisted.map((u) => u.transactionId)).toEqual(["t-extra"]);
  });
});
