import { json, withWorkspace } from "@/lib/api";
import { removeSource } from "@/lib/services/workspace";

export const DELETE = withWorkspace(async ({ db, ws, params }) => {
  await removeSource(db, ws.id, params.sourceId!);
  return json({ ok: true });
});
