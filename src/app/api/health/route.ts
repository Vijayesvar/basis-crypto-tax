import { getDb } from "@/db/client";
import { sql } from "drizzle-orm";
import { env, missingLiveKeys } from "@/config/env";

export const dynamic = "force-dynamic";

export async function GET() {
  let db = "ok";
  try {
    await (await getDb()).execute(sql`select 1`);
  } catch {
    db = "error";
  }
  return Response.json({ ok: db === "ok", db, mockProviders: env.mockProviders, liveKeysMissing: env.mockProviders ? [] : missingLiveKeys().length });
}
