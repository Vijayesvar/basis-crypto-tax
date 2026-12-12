import { fail, withWorkspace } from "@/lib/api";
import { buildReport } from "@/lib/services/workspace";

const TYPES = ["form8949", "income", "audit", "summary", "reconciliation"] as const;

export const GET = withWorkspace(async ({ db, ws, params }) => {
  const type = params.type as (typeof TYPES)[number];
  if (!TYPES.includes(type)) return fail("Unknown report.", 404);
  if (ws.reportVersion === 0) return fail("Run the workspace first.", 409);
  const r = await buildReport(db, ws, type);
  return new Response(r.body, {
    headers: { "content-type": `${r.contentType}; charset=utf-8`, "content-disposition": `attachment; filename="${r.filename}"`, "cache-control": "no-store" },
  });
});
