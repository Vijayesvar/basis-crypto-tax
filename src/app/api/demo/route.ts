/**
 * "Try the demo" from the marketing site: a plain form POST that creates a demo workspace, sets
 * its cookie and goes straight to it. No intermediate page, and it works without JavaScript.
 * POST only, so link prefetching and crawlers never create workspaces.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { clientIp, rateLimit } from "@/lib/security/rateLimit";
import { cookieName, cookieOptions } from "@/lib/security/workspaceAuth";
import { createWorkspace } from "@/lib/services/workspace";

export async function POST(req: NextRequest) {
  const back = new URL("/app?demo=1", req.url);
  if (!rateLimit(`ws:${clientIp(req)}`, 10, 60_000)) return NextResponse.redirect(back, 303);
  try {
    const db = await getDb();
    const { id, token } = await createWorkspace(db, { demo: true });
    const res = NextResponse.redirect(new URL(`/w/${id}`, req.url), 303);
    res.cookies.set(cookieName(id), token, cookieOptions);
    return res;
  } catch {
    return NextResponse.redirect(back, 303);
  }
}
