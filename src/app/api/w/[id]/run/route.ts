import { json, withWorkspace } from "@/lib/api";
import { startRun } from "@/lib/services/workspace";

export const POST = withWorkspace(async ({ db, ws }) => {
  await startRun(db, ws.id);
  return json({ ok: true });
});
