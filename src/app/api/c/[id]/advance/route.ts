import { json, withClient } from "@/lib/api";
import { advance } from "@/lib/pipeline/advance";

export const maxDuration = 30;

/** Lets the client's page finish recalculating after their answers, so follow-up questions appear. */
export const POST = withClient(async ({ ws }) => {
  const p = await advance(ws.id);
  return json({ status: p.status });
});
