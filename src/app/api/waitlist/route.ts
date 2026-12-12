import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { waitlist } from "@/db/schema";
import { body, fail, handleError, json } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/security/rateLimit";

const Schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  segment: z.enum(["DeFi user", "Active trader", "Accountant", "Other"]).optional().nullable(),
});

export async function POST(req: NextRequest) {
  if (!rateLimit(`waitlist:${clientIp(req)}`, 5, 60_000)) return fail("Too many tries. Wait a minute and try again.", 429);
  try {
    const b = await body(req, Schema);
    const db = await getDb();
    await db.insert(waitlist).values({ email: b.email, segment: b.segment ?? null }).onConflictDoNothing();
    return json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
