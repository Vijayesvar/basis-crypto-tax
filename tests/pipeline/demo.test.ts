import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { getDb, resetDbForTests } from "@/db/client";
import { classifications, movements, sources, transactions, workspaces } from "@/db/schema";
import { advance } from "@/lib/pipeline/advance";
import { answerQuestion, approve, buildReport, createWorkspace, deleteWorkspace, listQuestions, reviewData } from "@/lib/services/workspace";
import { loadLatestClassifications } from "@/lib/services/data";

async function ws(id: string) {
  const db = await getDb();
  const [w] = await db.select().from(workspaces).where(eq(workspaces.id, id));
  return w!;
}

async function runUntilStops(id: string) {
  for (let i = 0; i < 40; i++) {
    const p = await advance(id);
    if (["awaiting_answers", "ready_for_review", "approved", "error", "created"].includes(p.status)) return p;
  }
  throw new Error("pipeline did not stop");
}

describe("demo workspace pipeline (M8)", () => {
  let id = "";
  beforeAll(async () => {
    resetDbForTests();
    const db = await getDb();
    id = (await createWorkspace(db, { demo: true })).id;
  });

  it("goes from created to awaiting_answers through repeated advance calls", async () => {
    expect((await ws(id)).status).toBe("fetching");
    const p = await runUntilStops(id);
    expect(p.error).toBeNull();
    expect(p.status).toBe("awaiting_answers");
  });

  it("normalizes the demo dataset into the expected transactions", async () => {
    const db = await getDb();
    const txs = await db.select().from(transactions).where(eq(transactions.workspaceId, id));
    const movs = await db.select().from(movements).where(eq(movements.workspaceId, id));
    // 11 EVM hashes + 1 Base bridge-in + 3 Solana + 1 Bitcoin + 8 Coinbase rows (one hash is shared by MetaMask and Ledger)
    expect(txs.length).toBe(24);
    expect(movs.length).toBeGreaterThan(20);
    const wrap = txs.find((t) => t.methodName === "deposit");
    expect(wrap).toBeDefined();
  });

  it("classifies every transaction with a stored reason, including AI rows", async () => {
    const db = await getDb();
    const cls = await loadLatestClassifications(db, id);
    const txs = await db.select().from(transactions).where(eq(transactions.workspaceId, id));
    expect(cls.size).toBe(txs.length);
    for (const c of cls.values()) {
      expect(c.rationale.length).toBeGreaterThan(0);
      expect(c.ruleId || c.model).toBeTruthy();
    }
    const cats = [...cls.values()].map((c) => c.category);
    for (const c of ["self_transfer", "swap", "wrap", "stake_deposit", "spam", "fee_only", "buy", "sell", "income_staking"]) expect(cats).toContain(c);
    expect([...cls.values()].some((c) => c.source === "llm")).toBe(true);
    const btc = txs.find((t) => t.chain === "bitcoin")!;
    expect(cls.get(btc.id)!.category).toBe("self_transfer");
    expect((cls.get(btc.id)!.details as { pairTransactionId?: string }).pairTransactionId).toBeTruthy();
    const all = await db.select().from(classifications);
    expect(all.length).toBeGreaterThanOrEqual(txs.length);
  });

  it("asks 3 to 5 questions", async () => {
    const db = await getDb();
    const qs = await listQuestions(db, await ws(id));
    const kinds = qs.map((q) => q.kind).sort();
    expect(qs.length).toBeGreaterThanOrEqual(3);
    expect(qs.length).toBeLessThanOrEqual(5);
    expect(kinds).toContain("outbound_unknown");
    expect(kinds).toContain("missing_basis");
  });

  it("answers everything, computes, approves, and produces reports that match the review", async () => {
    const db = await getDb();
    for (let round = 0; round < 4; round++) {
      const qs = (await listQuestions(db, await ws(id))).filter((q) => !q.answer);
      if (!qs.length) break;
      for (const q of qs) {
        const notSure = q.options.find((o) => o.notSure) ?? q.options[0]!;
        await answerQuestion(db, await ws(id), q.id, { value: notSure.value });
      }
      await runUntilStops(id);
    }
    const p = await runUntilStops(id);
    expect(p.status).toBe("ready_for_review");
    const review = await reviewData(db, await ws(id));
    expect(review.money.shortTerm.lines).toBeGreaterThan(0);
    expect(review.money.income.lines).toBeGreaterThan(0);
    expect(review.counts.notSure).toBeGreaterThan(0);

    const draft = await buildReport(db, await ws(id), "form8949");
    expect(draft.body).toContain("DRAFT");
    await approve(db, await ws(id));
    expect((await ws(id)).status).toBe("approved");

    const f = await buildReport(db, await ws(id), "form8949");
    expect(f.body).not.toContain("DRAFT");
    const fLines = f.body.trim().split("\r\n");
    expect(fLines[0]!.startsWith("Part,Box,Description")).toBe(true); // header row first, notes at the end
    const totalLine = fLines.find((l) => l.startsWith("Total,"))!;
    const gainTotal = (await import("decimal.js")).default(review.money.shortTerm.gain).plus(review.money.longTerm.gain).toFixed(2);
    expect(totalLine.endsWith(`${gainTotal},,,`)).toBe(true);
    // No line that is zero on both sides; boxes in order.
    const dataLines = fLines.slice(1, fLines.indexOf(""));
    for (const l of dataLines) expect(l.includes(",0.00,0.00,")).toBe(false);
    const boxes = dataLines.map((l) => l.split(",")[1]!);
    expect([...boxes].sort((a, b) => "GHIJKL".indexOf(a) - "GHIJKL".indexOf(b))).toEqual(boxes);
    for (const t of ["income", "audit"] as const) {
      const r = await buildReport(db, await ws(id), t);
      expect(r.body.length).toBeGreaterThan(50);
      expect(r.body.startsWith("Date,")).toBe(true);
    }
    // A "Not sure" answer is never recorded as the user's own decision.
    const audit = (await buildReport(db, await ws(id), "audit")).body;
    expect(audit).toContain("Default after 'Not sure'");
    const summary = JSON.parse((await buildReport(db, await ws(id), "summary")).body);
    expect(summary.shortTermGainLoss).toBe(review.money.shortTerm.gain);
  });

  it("recomputes after a settings change", async () => {
    const db = await getDb();
    const before = (await reviewData(db, await ws(id))).money;
    const { updateSettings } = await import("@/lib/services/workspace");
    const w = await ws(id);
    await updateSettings(db, w, { ...(w.settings as Record<string, unknown>), taxYear: 2025, gasDisposal: false } as never);
    expect((await ws(id)).status).toBe("computing");
    await runUntilStops(id);
    const after = (await reviewData(db, await ws(id))).money;
    expect(after.shortTerm.lines).toBeLessThan(before.shortTerm.lines);
  });

  it("delete cascades all workspace rows", async () => {
    const db = await getDb();
    await deleteWorkspace(db, id);
    expect(await db.select().from(sources).where(eq(sources.workspaceId, id))).toHaveLength(0);
    expect(await db.select().from(transactions).where(eq(transactions.workspaceId, id))).toHaveLength(0);
  });
});

describe("demo Form 1099-DA check", () => {
  it("matches the Coinbase 1099-DA sale, flags the missing basis, and puts it in box H", async () => {
    resetDbForTests();
    const db = await getDb();
    const { id } = await createWorkspace(db, { demo: true });
    for (let round = 0; round < 4; round++) {
      await runUntilStops(id);
      const qs = (await listQuestions(db, await ws(id))).filter((q) => !q.answer);
      if (!qs.length) break;
      for (const q of qs) await answerQuestion(db, await ws(id), q.id, { value: (q.options.find((o) => o.notSure) ?? q.options[0]!).value });
    }
    await runUntilStops(id);
    const { checkBrokerForms } = await import("@/lib/services/broker");
    const { forms } = await checkBrokerForms(db, await ws(id));
    expect(forms).toHaveLength(1);
    const [line] = forms[0]!.result.lines;
    expect(line!.status).toBe("basis_missing");
    expect(line!.ours!.proceeds).toBe("3880.50");
    expect(line!.reporting).toBe("basis_not_reported");
    const D = (await import("decimal.js")).default;
    expect(new D(forms[0]!.result.totals.overstatement).toFixed(2)).toBe(new D("3880.50").minus(line!.ours!.gain).toFixed(2));
    const f8949 = (await buildReport(db, await ws(id), "form8949")).body;
    const ethLines = f8949.split("\r\n").filter((l) => l.includes("06/12/2025") && l.includes(" ETH"));
    expect(ethLines.length).toBeGreaterThan(0);
    for (const l of ethLines) expect(l.startsWith("I,H,")).toBe(true);
    expect(f8949.split("\r\n").some((l) => l.startsWith("I,I,"))).toBe(true);
    const recon = (await buildReport(db, await ws(id), "reconciliation")).body;
    expect(recon).toContain("Basis not reported");
  });
});
