import { json, withWorkspace } from "@/lib/api";
import { cookieName } from "@/lib/security/workspaceAuth";
import { deleteWorkspace, workspaceStatus } from "@/lib/services/workspace";
import { NextResponse } from "next/server";
import { env, missingLiveKeys } from "@/config/env";

export const dynamic = "force-dynamic";

export const GET = withWorkspace(async ({ db, ws }) => {
  const s = await workspaceStatus(db, ws);
  const setup = ws.isDemo || env.mockProviders ? [] : missingLiveKeys();
  return json({ ...s, setupProblems: setup, demoMode: ws.isDemo || env.mockProviders });
});

export const DELETE = withWorkspace(async ({ db, ws }) => {
  await deleteWorkspace(db, ws.id);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(cookieName(ws.id));
  return res;
});
