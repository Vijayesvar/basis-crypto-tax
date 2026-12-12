/**
 * advance(workspaceId): runs the current stage for at most TIME_BUDGET_MS, persists progress,
 * and moves to the next stage when the current one finishes. The client polls it every 1.5 seconds.
 *
 * Concurrency: a lease row (lease_until) guards each workspace so two polls can't run the same stage
 * twice. This is used instead of a session advisory lock because pooled serverless connections
 * (Neon pooler, pgbouncer) don't keep a session between statements.
 */
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { auditLog, workspaces } from "@/db/schema";
import { TIME_BUDGET_MS } from "@/config/app";
import { log } from "@/lib/util/log";
import { ProviderError } from "@/lib/providers/http";
import { openQuestionCount } from "@/lib/services/data";
import { stageClassify, stageCompute, stageFetch, stageNormalize, stagePrice } from "./stages";

export type Status = (typeof workspaces.$inferSelect)["status"];
export interface Progress {
  status: Status;
  stage: string;
  done: number;
  total: number;
  message: string;
  error: string | null;
}

export const TERMINAL: Status[] = ["created", "awaiting_answers", "ready_for_review", "approved", "error"];

const STAGE_LABEL: Partial<Record<Status, string>> = {
  fetching: "Fetching history", normalizing: "Grouping transactions", pricing: "Pricing every leg", classifying: "Classifying",
  awaiting_answers: "Waiting for your answers", computing: "Computing gains and income", ready_for_review: "Ready for review",
  approved: "Approved", error: "Stopped",
};

async function acquireLease(db: DB, id: string): Promise<boolean> {
  const rows = await db
    .update(workspaces)
    .set({ leaseUntil: sql`now() + interval '25 seconds'` })
    .where(and(eq(workspaces.id, id), or(isNull(workspaces.leaseUntil), lt(workspaces.leaseUntil, sql`now()`))))
    .returning({ id: workspaces.id });
  return rows.length > 0;
}

async function releaseLease(db: DB, id: string) {
  await db.update(workspaces).set({ leaseUntil: null }).where(eq(workspaces.id, id));
}

function toProgress(ws: typeof workspaces.$inferSelect): Progress {
  const p = ws.progress;
  return { status: ws.status, stage: STAGE_LABEL[ws.status] ?? ws.status, done: p.done, total: p.total, message: p.message, error: ws.lastError };
}

export async function setStatus(db: DB, id: string, status: Status, message = "", extra: Partial<typeof workspaces.$inferInsert> = {}) {
  await db.update(workspaces).set({ status, progress: { stage: status, done: 0, total: 0, message }, updatedAt: new Date(), ...extra }).where(eq(workspaces.id, id));
}

export async function advance(workspaceId: string, budgetMs = TIME_BUDGET_MS): Promise<Progress> {
  const db = await getDb();
  const start = Date.now();
  const deadline = start + budgetMs;
  if (!(await acquireLease(db, workspaceId))) {
    const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
    if (!ws) throw new Error("not found");
    return toProgress(ws);
  }
  try {
    // Several quick stages can run in one call while there's budget left.
    for (let hops = 0; hops < 8 && Date.now() < deadline; hops++) {
      const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
      if (!ws) throw new Error("not found");
      if (ws.status === "created" || ws.status === "ready_for_review" || ws.status === "approved" || ws.status === "error") return toProgress(ws);

      let next: Status | null = null;
      let progress = { done: 0, total: 0, message: "" };
      switch (ws.status) {
        case "fetching": {
          const r = await stageFetch(db, ws, deadline);
          progress = { done: r.doneCount ?? 0, total: r.total ?? 0, message: r.message };
          if (r.done) next = "normalizing";
          break;
        }
        case "normalizing": {
          const r = await stageNormalize(db, ws);
          progress = { done: r.doneCount ?? 0, total: r.total ?? 0, message: r.message };
          next = "pricing";
          break;
        }
        case "pricing": {
          const r = await stagePrice(db, ws, deadline);
          progress = { done: r.doneCount ?? 0, total: r.total ?? 0, message: r.message };
          if (r.done) next = "classifying";
          break;
        }
        case "classifying": {
          const r = await stageClassify(db, ws, deadline);
          progress = { done: r.doneCount ?? 0, total: r.total ?? 0, message: r.message };
          if (r.done) next = (await openQuestionCount(db, ws.id)) > 0 ? "awaiting_answers" : "computing";
          break;
        }
        case "awaiting_answers": {
          const open = await openQuestionCount(db, ws.id);
          if (open > 0) {
            await db.update(workspaces).set({ progress: { stage: ws.status, done: 0, total: open, message: `${open} question${open > 1 ? "s" : ""} waiting` } }).where(eq(workspaces.id, ws.id));
            const [fresh] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
            return toProgress(fresh!);
          }
          next = "computing";
          break;
        }
        case "computing": {
          const r = await stageCompute(db, ws);
          progress = { done: 0, total: 0, message: r.message };
          next = r.newQuestions > 0 ? "awaiting_answers" : "ready_for_review";
          break;
        }
      }
      await db.update(workspaces).set({
        status: next ?? ws.status,
        progress: { stage: next ?? ws.status, ...progress },
        lastError: null,
        updatedAt: new Date(),
      }).where(eq(workspaces.id, ws.id));
      if (next === "ready_for_review") await db.insert(auditLog).values({ workspaceId: ws.id, actor: "system", action: "computed", data: { message: progress.message } });
      if (!next) break; // stage needs another call
    }
  } catch (e) {
    const human = e instanceof ProviderError
      ? `A data provider failed: ${e.message}. Check your API keys and plan, then retry.`
      : "Something went wrong while processing. Retry, and if it keeps failing, check the server logs.";
    log.error("advance failed", { workspaceId, error: e instanceof Error ? e.stack ?? e.message : String(e) });
    if (!(e instanceof ProviderError && e.retryable)) {
      await db.update(workspaces).set({ status: "error", lastError: human, progress: { stage: "error", done: 0, total: 0, message: human } }).where(eq(workspaces.id, workspaceId));
    }
  } finally {
    await releaseLease(db, workspaceId);
  }
  const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
  return toProgress(ws!);
}
