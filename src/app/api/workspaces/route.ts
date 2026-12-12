import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { fail, handleError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/security/rateLimit";
import { cookieName, cookieOptions } from "@/lib/security/workspaceAuth";
import { createWorkspace } from "@/lib/services/workspace";

const Schema = z.object({ demo: z.boolean().optional() });

export async function POST(req: NextRequest) {
  if (!rateLimit(`ws:${clientIp(req)}`, 10, 60_000)) return fail("Too many workspaces created. Wait a minute and try again.", 429);
  try {
    const b = Schema.parse(await req.json().catch(() => ({})));
    const db = await getDb();
    const { id, token } = await createWorkspace(db, { demo: Boolean(b.demo) });
    const res = NextResponse.json({ id, token });
    res.cookies.set(cookieName(id), token, cookieOptions);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
