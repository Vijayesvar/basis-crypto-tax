/** The landing page's mock-ups must match what the demo actually shows. */
import { expect, it } from "vitest";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;
process.env.MOCK_PROVIDERS = "true";

import { getDb, resetDbForTests } from "@/db/client";
import { workspaces } from "@/db/schema";
import { advance } from "@/lib/pipeline/advance";
import { answerQuestion, buildReport, createWorkspace, listQuestions, listTransactions, reviewData } from "@/lib/services/workspace";
import { checkBrokerForms } from "@/lib/services/broker";
import { DEMO_FACTS as F } from "@/config/demoFacts";

async function ws(id: string) { const db = await getDb(); const [w] = await db.select().from(workspaces).where(eq(workspaces.id, id)); return w!; }
async function run(id: string) {
  for (let i = 0; i < 40; i++) { const p = await advance(id); if (["awaiting_answers", "ready_for_review", "approved", "error", "created"].includes(p.status)) return p; }
  throw new Error("pipeline did not stop");
}

it("landing page demo facts match a real demo run", async () => {
  resetDbForTests();
  const db = await getDb();
  const { id } = await createWorkspace(db, { demo: true });
  await run(id);

  const qs = await listQuestions(db, await ws(id));
  expect(qs).toHaveLength(F.questions);
  const q = qs[F.question.position - 1]!;
  expect(q.prompt).toBe(F.question.prompt);
  expect(q.options.map((o) => o.label)).toEqual([...F.question.options]);

  for (let r = 0; r < 4; r++) {
    const open = (await listQuestions(db, await ws(id))).filter((x) => !x.answer);
    if (!open.length) break;
    for (const x of open) await answerQuestion(db, await ws(id), x.id, { value: (x.options.find((o) => o.notSure) ?? x.options[0]!).value });
    await run(id);
  }

  const review = await reviewData(db, await ws(id));
  expect(review.taxYear).toBe(F.taxYear);
  expect(review.counts.transactions).toBe(F.transactions);
  expect(review.money.shortTerm.gain).toBe(F.review.shortTerm.gain);
  expect(review.money.shortTerm.lines).toBe(F.review.shortTerm.disposals);
  expect(review.money.longTerm.gain).toBe(F.review.longTerm.gain);
  expect(review.money.longTerm.lines).toBe(F.review.longTerm.disposals);
  expect(review.money.income.total).toBe(F.review.income.total);
  expect(review.money.income.lines).toBe(F.review.income.items);

  const { rows } = await listTransactions(db, await ws(id), { page: 1, pageSize: 200 });
  for (const f of F.rows) {
    const r = rows.find((x) => x.dateLabel === f.date && x.summary === f.what);
    expect(r, `${f.date} ${f.what}`).toBeTruthy();
    expect(r!.categoryLabel).toBe(f.category);
    const by = r!.decidedBy === "Rule" ? `Rule ${r!.ruleId}` : r!.decidedBy;
    expect(by).toBe(f.by);
    if (f.conf !== null) expect(Math.round(r!.confidence * 100)).toBe(f.conf);
  }
  const why = rows.find((x) => x.rationale === F.why.rationale);
  expect(why?.ruleId).toBe(F.why.rule);
  const f8949 = (await buildReport(db, await ws(id), "form8949")).body;
  expect(f8949.split("\r\n").some((l) => l.includes(`,${F.why.lot},`) && l.includes(`,${F.why.gain},`) && l.includes("0.5 ETH,"))).toBe(true);

  for (const a of F.audit) {
    const r = rows.find((x) => x.date.startsWith(a.date) && (a.by === "rule" ? x.ruleId === a.ref : a.by === "ai" ? x.decidedBy === "AI" && x.confidence.toFixed(2) === a.ref : x.notSureDefault));
    expect(r, `${a.date} ${a.what}`).toBeTruthy();
  }

  const { forms } = await checkBrokerForms(db, await ws(id));
  const t = forms[0]!.result.totals;
  expect(t.brokerProceeds).toBe(F.broker.proceeds);
  expect(t.ourGainMatched).toBe(F.broker.realGain);
  expect(t.overstatement).toBe(F.broker.overstatement);
}, 120000);
