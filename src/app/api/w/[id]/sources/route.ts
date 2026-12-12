import { body, json, withWorkspace } from "@/lib/api";
import { AddSourceSchema, addAddressSources } from "@/lib/services/workspace";

export const POST = withWorkspace(async ({ req, db, ws }) => {
  const b = await body(req, AddSourceSchema);
  const added = await addAddressSources(db, ws.id, b);
  return json({ added });
});
