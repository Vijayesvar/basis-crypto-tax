import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;

import { getDb, resetDbForTests } from "@/db/client";
import { auditLog, workspaces } from "@/db/schema";
import { advance } from "@/lib/pipeline/advance";
import { clientView, createClientLink, createWorkspace, revokeClientLink, answerQuestion } from "@/lib/services/workspace";
import { tokenMatches } from "@/lib/security/workspaceAuth";
import { activeTaxYear } from "@/lib/util/time";

async function ws(id: string) {
  const db = await getDb();
  const [w] = await db.select().from(workspaces).where(eq(workspaces.id, id));
  return w!;
}

describe("accountant client link", () => {
  it("stores only a hash, is separate from the owner link, shows questions only, and can be revoked", async () => {
    resetDbForTests();
    const db = await getDb();
    const { id, token: ownerToken } = await createWorkspace(db, { demo: true });
    for (let i = 0; i < 40; i++) {
      const p = await advance(id);
      if (p.status === "awaiting_answers") break;
    }

    const { token } = await createClientLink(db, await ws(id), { clientName: "Alex" });
    const w = await ws(id);
    expect(w.clientSecretHash).not.toBe(token);
    expect(tokenMatches(token, w.clientSecretHash!)).toBe(true);
    expect(tokenMatches(ownerToken, w.clientSecretHash!)).toBe(false);
    expect(tokenMatches(token, w.secretHash)).toBe(false);

    const view = await clientView(db, w);
    expect(view.clientName).toBe("Alex");
    expect(view.questions.length).toBeGreaterThan(0);
    expect(Object.keys(view)).toEqual(["taxYear", "clientName", "status", "questions"]);

    const q = view.questions[0]!;
    await answerQuestion(db, w, q.id, { value: (q.options.find((o) => o.notSure) ?? q.options.find((o) => !o.input))!.value }, "client_link");
    const logs = await db.select().from(auditLog).where(eq(auditLog.workspaceId, id));
    expect(logs.some((l) => l.action === "question_answered" && (l.data as { via?: string }).via === "client_link")).toBe(true);
    expect(logs.some((l) => l.action === "client_link_created")).toBe(true);

    await revokeClientLink(db, await ws(id));
    expect((await ws(id)).clientSecretHash).toBeNull();
  });

  it("rejects a client name that looks like a seed phrase", async () => {
    const db = await getDb();
    const { id } = await createWorkspace(db, { demo: false });
    const phrase = "abandon ability able about above absent absorb abstract absurd abuse access accident";
    await expect(createClientLink(db, await ws(id), { clientName: phrase })).rejects.toThrow();
  });
});

describe("activeTaxYear", () => {
  it("is last year through October and this year from November", () => {
    expect(activeTaxYear(new Date("2026-04-15T12:00:00Z"))).toBe(2025);
    expect(activeTaxYear(new Date("2026-10-31T12:00:00Z"))).toBe(2025);
    expect(activeTaxYear(new Date("2026-11-01T12:00:00Z"))).toBe(2026);
    expect(activeTaxYear(new Date("2026-12-12T12:00:00Z"))).toBe(2026);
  });
});
