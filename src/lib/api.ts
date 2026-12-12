import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError, type ZodType } from "zod";
import { getDb, type DB } from "@/db/client";
import { workspaces } from "@/db/schema";
import { cookieName, cookieOptions, tokenMatches } from "@/lib/security/workspaceAuth";
import { UserError } from "@/lib/services/workspace";
import type { Workspace } from "@/lib/services/data";
import { log } from "@/lib/util/log";

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (args: { req: NextRequest; db: DB; ws: Workspace; params: Record<string, string> }) => Promise<Response>;

/** Every /api/w/:id route needs the workspace cookie, or ?k= on first visit (which then sets the cookie). */
export function withWorkspace(handler: Handler) {
  return async (req: NextRequest, ctx: Ctx) => {
    const params = await ctx.params;
    const id = params.id ?? "";
    if (!UUID.test(id)) return fail("Workspace not found.", 404);
    try {
      const db = await getDb();
      const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, id));
      if (!ws) return fail("Workspace not found.", 404);
      const fromQuery = req.nextUrl.searchParams.get("k");
      const token = req.cookies.get(cookieName(id))?.value ?? fromQuery;
      if (!tokenMatches(token, ws.secretHash)) return fail("You don't have access to this workspace. Open it with your private link.", 401);
      const res = await handler({ req, db, ws, params });
      if (fromQuery && token === fromQuery && res instanceof NextResponse) res.cookies.set(cookieName(id), fromQuery, cookieOptions);
      return res;
    } catch (e) {
      return handleError(e);
    }
  };
}

export function handleError(e: unknown): Response {
  if (e instanceof UserError) return fail(e.message, e.status);
  if (e instanceof ZodError) return fail(e.issues.map((i) => i.message).join(". "), 400);
  const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : undefined;
  log.error("api error", { error: e instanceof Error ? e.message : String(e), cause });
  return fail("Something went wrong on our side. Please try again.", 500);
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new UserError("Request body must be JSON.");
  }
  return schema.parse(raw);
}
