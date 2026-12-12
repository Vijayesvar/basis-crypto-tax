import { describe, expect, it, beforeEach } from "vitest";
import { runEngine } from "@/lib/tax/engine";
import type { DisposalEvent, IncomeEvent, EngineTx } from "@/lib/tax/types";
import { BASE_ETH, ETH, TOKEN, USD, USDC, USDC_BASE, WETH, leg, resetIds, settings, tx } from "./helpers";

const disposals = (r: ReturnType<typeof runEngine>) => r.events.filter((e): e is DisposalEvent => e.kind === "disposal");
const incomes = (r: ReturnType<typeof runEngine>) => r.events.filter((e): e is IncomeEvent => e.kind === "income");
const s = (d: { toFixed: () => string }) => d.toFixed();

beforeEach(() => resetIds());

describe("tax engine (BUILD_SPEC 18.1)", () => {
  it("1. buy 1 ETH for $2,000, sell 0.5 for $1,500", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-10T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")]),
        tx("2025-03-10T00:00:00Z", "sell", [leg("out", ETH, "0.5", "1500"), leg("in", USD, "1500")]),
      ],
    });
    const d = disposals(r);
    expect(d).toHaveLength(1);
    expect(s(d[0]!.proceedsUsd)).toBe("1500");
    expect(s(d[0]!.costBasisUsd)).toBe("1000");
    expect(s(d[0]!.gainUsd)).toBe("500");
    expect(d[0]!.term).toBe("short");
  });

  const twoLots = () => [
    tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "1000"), leg("out", USD, "1000")]),
    tx("2025-02-01T00:00:00Z", "buy", [leg("in", ETH, "1", "3000"), leg("out", USD, "3000")]),
    tx("2025-03-01T00:00:00Z", "sell", [leg("out", ETH, "1.5", "3000"), leg("in", USD, "3000")]),
  ];

  it("2. two lots FIFO", () => {
    const r = runEngine({ settings: settings(), transactions: twoLots() });
    const d = disposals(r);
    expect(d).toHaveLength(2);
    expect(s(d[0]!.costBasisUsd)).toBe("1000");
    expect(s(d[1]!.costBasisUsd)).toBe("1500");
    const basis = d.reduce((a, e) => a.plus(e.costBasisUsd), d[0]!.costBasisUsd.minus(d[0]!.costBasisUsd));
    const gain = d.reduce((a, e) => a.plus(e.gainUsd), d[0]!.gainUsd.minus(d[0]!.gainUsd));
    expect(s(basis)).toBe("2500");
    expect(s(gain)).toBe("500");
  });

  it("3. two lots HIFO", () => {
    const r = runEngine({ settings: settings({ lotMethod: "HIFO" }), transactions: twoLots() });
    const d = disposals(r);
    expect(s(d[0]!.costBasisUsd)).toBe("3000");
    expect(s(d[1]!.costBasisUsd)).toBe("500");
    const gain = d[0]!.gainUsd.plus(d[1]!.gainUsd);
    expect(s(gain)).toBe("-500");
  });

  it("4. holding period boundary", () => {
    const mk = (sold: string) =>
      runEngine({
        settings: settings(),
        transactions: [
          tx("2024-01-01T12:00:00Z", "buy", [leg("in", ETH, "1", "1000"), leg("out", USD, "1000")]),
          tx(sold, "sell", [leg("out", ETH, "1", "2000"), leg("in", USD, "2000")]),
        ],
      });
    expect(disposals(mk("2025-01-01T12:00:00Z"))[0]!.term).toBe("short");
    expect(disposals(mk("2025-01-02T12:00:00Z"))[0]!.term).toBe("long");
  });

  it("5. self-transfer keeps acquisition date and basis", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2024-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "1000"), leg("out", USD, "1000")]),
        tx("2024-06-01T00:00:00Z", "self_transfer", [leg("out", ETH, "1", "2500", "A"), leg("in", ETH, "1", "2500", "B")]),
        tx("2025-03-01T00:00:00Z", "sell", [leg("out", ETH, "1", "3000", "B"), leg("in", USD, "3000", undefined, "B")]),
      ],
    });
    const d = disposals(r);
    expect(d).toHaveLength(1);
    expect(d[0]!.sourceId).toBe("B");
    expect(d[0]!.acquiredAt.toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(s(d[0]!.costBasisUsd)).toBe("1000");
    expect(d[0]!.term).toBe("long");
    expect(r.events.filter((e) => e.transactionId === "t002")).toHaveLength(0);
  });

  it("6. swap ETH for USDC", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")]),
        tx("2025-02-01T00:00:00Z", "swap", [leg("out", ETH, "1", "3000"), leg("in", USDC, "3000", "3000")]),
      ],
    });
    const d = disposals(r);
    expect(s(d[0]!.gainUsd)).toBe("1000");
    const usdcLot = r.lots.find((l) => l.assetKey === USDC)!;
    expect(s(usdcLot.costBasisUsd)).toBe("3000");
  });

  it("7. wrap ETH to WETH, non-taxable and taxable", () => {
    const txs = () => [
      tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")]),
      tx("2025-02-01T00:00:00Z", "wrap", [leg("out", ETH, "1", "2500"), leg("in", WETH, "1", "2500")]),
    ];
    resetIds();
    const r1 = runEngine({ settings: settings(), transactions: txs() });
    expect(r1.events).toHaveLength(0);
    const weth = r1.lots.find((l) => l.assetKey === WETH)!;
    expect(weth.acquiredAt.toISOString()).toBe("2025-01-01T00:00:00.000Z");
    expect(s(weth.costBasisUsd)).toBe("2000");
    expect(s(weth.remaining)).toBe("1");

    resetIds();
    const r2 = runEngine({ settings: settings({ wrapTaxable: true }), transactions: txs() });
    const d = disposals(r2);
    expect(d).toHaveLength(1);
    expect(s(d[0]!.gainUsd)).toBe("500");
    expect(s(r2.lots.find((l) => l.assetKey === WETH)!.costBasisUsd)).toBe("2500");
  });

  it("8. airdrop income then sale", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "income_airdrop", [leg("in", TOKEN, "100", "200")]),
        tx("2025-02-01T00:00:00Z", "sell", [leg("out", TOKEN, "100", "300"), leg("in", USD, "300")]),
      ],
    });
    const inc = incomes(r);
    expect(inc).toHaveLength(1);
    expect(s(inc[0]!.valueUsd)).toBe("200");
    expect(inc[0]!.incomeType).toBe("airdrop");
    expect(s(disposals(r)[0]!.gainUsd)).toBe("100");
  });

  it("9. staking reward income at FMV", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [tx("2025-04-01T00:00:00Z", "income_staking", [leg("in", ETH, "0.01", "31.25")])],
    });
    const inc = incomes(r);
    expect(inc).toHaveLength(1);
    expect(inc[0]!.incomeType).toBe("staking");
    expect(s(inc[0]!.valueUsd)).toBe("31.25");
    expect(s(r.lots[0]!.costBasisUsd)).toBe("31.25");
    expect(r.lots[0]!.origin).toBe("income");
  });

  it("10. not enough lots creates unknown basis and a missing_basis entry", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1.5", "3000"), leg("out", USD, "3000")]),
        tx("2025-06-01T00:00:00Z", "sell", [leg("out", ETH, "2", "6000"), leg("in", USD, "6000")]),
      ],
    });
    const d = disposals(r);
    expect(d).toHaveLength(2);
    const known = d.find((e) => !e.basisUnknown)!;
    const unknown = d.find((e) => e.basisUnknown)!;
    expect(s(known.amount)).toBe("1.5");
    expect(s(known.costBasisUsd)).toBe("3000");
    expect(s(unknown.amount)).toBe("0.5");
    expect(s(unknown.costBasisUsd)).toBe("0");
    expect(s(unknown.proceedsUsd)).toBe("1500");
    expect(unknown.term).toBe("short");
    expect(r.missingBasis).toHaveLength(1);
    expect(s(r.missingBasis[0]!.shortfall)).toBe("0.5");
  });

  it("11. swap with gas fee: proceeds reduced, gas disposal created", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "2", "3000"), leg("out", USD, "3000")]),
        tx("2025-02-01T00:00:00Z", "swap", [leg("out", ETH, "1", "3000"), leg("in", USDC, "3000", "3000")], {
          fees: [{ asset: ETH, amount: "0.005", usd: "10" }],
        }),
      ],
    });
    const d = disposals(r);
    const main = d.find((e) => !e.isFee)!;
    const gas = d.find((e) => e.isFee)!;
    expect(s(main.proceedsUsd)).toBe("2990");
    expect(s(main.gainUsd)).toBe("1490");
    expect(s(gas.amount)).toBe("0.005");
    expect(s(gas.proceedsUsd)).toBe("10");
    expect(s(gas.costBasisUsd)).toBe("7.5");
    const ethLeft = r.lots.filter((l) => l.assetKey === ETH).reduce((a, l) => a.plus(l.remaining), main.amount.minus(main.amount));
    expect(s(ethLeft)).toBe("0.995");
  });

  it("12. spam in and out produces nothing", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "spam", [leg("in", TOKEN, "1000000", null)]),
        tx("2025-01-02T00:00:00Z", "spam", [leg("out", TOKEN, "1000000", null)]),
      ],
    });
    expect(r.events).toHaveLength(0);
    expect(r.lots).toHaveLength(0);
  });

  it("13. matched bridge USDC Ethereum to Base keeps date and basis", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", USDC, "1000", "1000"), leg("out", USD, "1000")]),
        tx("2025-02-01T00:00:00Z", "self_transfer", [leg("out", USDC, "1000", "1000", "A")], { id: "bridgeOut", details: { pairTransactionId: "bridgeIn" } }),
        tx("2025-02-01T00:10:00Z", "self_transfer", [leg("in", USDC_BASE, "999.5", "999.5", "B")], { id: "bridgeIn", details: { pairTransactionId: "bridgeOut" } }),
      ],
    });
    expect(r.events).toHaveLength(0);
    const baseLot = r.lots.find((l) => l.assetKey === USDC_BASE)!;
    expect(baseLot.acquiredAt.toISOString()).toBe("2025-01-01T00:00:00.000Z");
    expect(s(baseLot.costBasisUsd)).toBe("1000");
    expect(s(baseLot.remaining)).toBe("999.5");
    expect(baseLot.sourceId).toBe("B");
  });

  it("14. gift_sent consumes lots with no event and a warning", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")]),
        tx("2025-02-01T00:00:00Z", "gift_sent", [leg("out", ETH, "0.4", "1200")]),
      ],
    });
    expect(r.events).toHaveLength(0);
    expect(s(r.lots.find((l) => l.assetKey === ETH)!.remaining)).toBe("0.6");
    expect(r.warnings.some((w) => w.code === "gift_sent" && w.transactionId === "t002")).toBe(true);
  });

  it("15. payment_sent is a disposal at FMV", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "0.1", "200"), leg("out", USD, "200")]),
        tx("2025-02-01T00:00:00Z", "payment_sent", [leg("out", ETH, "0.1", "300")]),
      ],
    });
    const d = disposals(r);
    expect(d).toHaveLength(1);
    expect(s(d[0]!.proceedsUsd)).toBe("300");
    expect(s(d[0]!.gainUsd)).toBe("100");
  });

  it("16. precision: 18 decimals and large values do not drift", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "123456789.000000000000000001", "246913578000.000000000000002"), leg("out", USD, "246913578000.000000000000002")]),
        tx("2025-02-01T00:00:00Z", "sell", [leg("out", ETH, "0.000000000000000001", "0.000000000000000003"), leg("in", USD, "0.000000000000000003")]),
        tx("2025-03-01T00:00:00Z", "sell", [leg("out", ETH, "123456789", "370370367000.01"), leg("in", USD, "370370367000.01")]),
      ],
    });
    const d = disposals(r);
    expect(s(d[0]!.amount)).toBe("0.000000000000000001");
    expect(s(d[0]!.costBasisUsd)).toBe("0.000000000000002");
    expect(s(d[1]!.costBasisUsd)).toBe("246913578000");
    expect(s(d[1]!.gainUsd)).toBe("123456789000.01");
    expect(s(r.lots[0]!.remaining)).toBe("0");
  });

  it("17. loss case", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "3000"), leg("out", USD, "3000")]),
        tx("2025-02-01T00:00:00Z", "sell", [leg("out", ETH, "1", "1000"), leg("in", USD, "1000")]),
      ],
    });
    expect(s(disposals(r)[0]!.gainUsd)).toBe("-2000");
  });

  it("18. determinism: shuffled input gives identical output", () => {
    const build = (): EngineTx[] => {
      resetIds();
      return [
        ...twoLots(),
        tx("2025-03-05T00:00:00Z", "swap", [leg("out", ETH, "0.25", "800"), leg("in", USDC, "800", "800")], { fees: [{ asset: ETH, amount: "0.001", usd: "3" }] }),
        tx("2025-03-06T00:00:00Z", "income_airdrop", [leg("in", TOKEN, "50", "75")]),
        tx("2025-03-07T00:00:00Z", "self_transfer", [leg("out", USDC, "400", "400", "A"), leg("in", USDC, "400", "400", "B")]),
      ];
    };
    const a = runEngine({ settings: settings(), transactions: build() });
    const shuffled = build().reverse();
    const b = runEngine({ settings: settings(), transactions: [shuffled[2]!, ...shuffled.filter((_, i) => i !== 2)] });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});

describe("tax engine extras", () => {
  it("bridge as Base ETH keeps basis across chains", () => {
    const r = runEngine({
      settings: settings(),
      transactions: [
        tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")]),
        tx("2025-02-01T00:00:00Z", "self_transfer", [leg("out", ETH, "1", "2500", "A"), leg("in", BASE_ETH, "1", "2500", "B")]),
      ],
    });
    expect(r.events).toHaveLength(0);
    expect(s(r.lots.find((l) => l.assetKey === BASE_ETH)!.costBasisUsd)).toBe("2000");
  });

  it("buy fee is added to basis when feeTreatment=adjust and ignored otherwise", () => {
    const mk = (feeTreatment: "adjust" | "ignore") => {
      resetIds();
      return runEngine({
        settings: settings({ feeTreatment }),
        transactions: [tx("2025-01-01T00:00:00Z", "buy", [leg("in", ETH, "1", "2000"), leg("out", USD, "2000")], { fees: [{ asset: USD, amount: "5", usd: "5" }] })],
      });
    };
    expect(s(mk("adjust").lots[0]!.costBasisUsd)).toBe("2005");
    expect(s(mk("ignore").lots[0]!.costBasisUsd)).toBe("2000");
  });
});
