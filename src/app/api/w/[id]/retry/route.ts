import { json, withWorkspace } from "@/lib/api";
import { setStatus } from "@/lib/pipeline/advance";

/** After an error, resume from fetching. Finished sources and cached prices make the rerun quick. */
export const POST = withWorkspace(async ({ db, ws }) => {
  await setStatus(db, ws.id, "fetching", "Retrying", { lastError: null });
  return json({ ok: true });
});
