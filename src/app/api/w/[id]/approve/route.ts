import { z } from "zod";
import { body, json, withWorkspace } from "@/lib/api";
import { approve } from "@/lib/services/workspace";

const Schema = z.object({ acknowledged: z.literal(true, { message: "Tick the box to confirm you reviewed the results." }) });

export const POST = withWorkspace(async ({ req, db, ws }) => {
  await body(req, Schema);
  await approve(db, ws);
  return json({ ok: true });
});
