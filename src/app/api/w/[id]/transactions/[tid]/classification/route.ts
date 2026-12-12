import { body, json, withWorkspace } from "@/lib/api";
import { OverrideSchema, overrideClassification } from "@/lib/services/workspace";

export const POST = withWorkspace(async ({ req, db, ws, params }) => {
  const b = await body(req, OverrideSchema);
  await overrideClassification(db, ws, params.tid!, b.category);
  return json({ ok: true });
});
