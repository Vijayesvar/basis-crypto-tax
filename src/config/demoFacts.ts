/**
 * Every number and row the landing page shows about the product comes from the demo workspace.
 * tests/pipeline/demoFacts.test.ts runs the demo and fails if any of these drift, so the
 * mock-ups can't promise something "Try the demo" doesn't show.
 *
 * Results are what you get after answering "Not sure" to every demo question.
 */
export const DEMO_FACTS = {
  taxYear: 2025,
  transactions: 24,
  questions: 4,
  review: {
    shortTerm: { gain: "1729.35", disposals: 15 },
    longTerm: { gain: "0.00", disposals: 0 },
    income: { total: "1028.50", items: 3 },
  },
  /** Rows as the Transactions page lists them. by: Rule id, "AI" or "Default". conf: percent, or null. */
  rows: [
    { date: "10 Jul 2025", what: "out 4 SOL / in 600.5 USDC", category: "Swap", by: "Rule R7", conf: 95 },
    { date: "12 Jun 2025", what: "out 1.5 ETH", category: "Sell", by: "Rule R6", conf: 99 },
    { date: "20 May 2025", what: "out 0.4 ETH", category: "Payment sent (default)", by: "Default after 'Not sure'", conf: null },
    { date: "5 Mar 2025", what: "out 0.3 ETH / in 0.3 stETH", category: "Stake / deposit", by: "Rule R14", conf: 97 },
    { date: "11 Feb 2025", what: "out 500 USDC / in 0.188 ETH", category: "Swap", by: "AI", conf: 93 },
    { date: "10 Feb 2025", what: "out 1,000 USDC", category: "Own transfer", by: "Rule R4", conf: 95 },
    { date: "3 Feb 2025", what: "out 0.5 ETH / in 1,399.12 USDC", category: "Swap", by: "Rule R7", conf: 95 },
  ],
  question: {
    position: 3,
    prompt: "On 20 May 2025 you sent 0.4 ETH ($1,000.00) to 0xb0b0...0003. What was this?",
    options: ["My own wallet I haven't added", "Payment for something", "Gift", "Sold it for cash", "Not sure"],
  },
  why: {
    rationale: "Swapped 0.5 ETH ($1,400.00) for 1,399.12 USDC ($1,399.12) on Uniswap Universal Router.",
    rule: "R7",
    lot: "11/04/2024",
    gain: "186.30",
  },
  /** Audit trail rows: date, who decided, rule or confidence, what. */
  audit: [
    { date: "2025-06-12", by: "rule", ref: "R6", what: "Sold 1.5 ETH on the exchange for dollars" },
    { date: "2025-05-20", by: "default", ref: "not sure", what: "Payment sent, the conservative default" },
    { date: "2025-03-05", by: "rule", ref: "R14", what: "Deposited 0.3 ETH into Lido stETH" },
    { date: "2025-02-11", by: "ai", ref: "0.93", what: "Swap of USDC for ETH on Base" },
  ],
  broker: { proceeds: "3880.50", realGain: "1470.50", overstatement: "2410.00", box: "H" },
} as const;
