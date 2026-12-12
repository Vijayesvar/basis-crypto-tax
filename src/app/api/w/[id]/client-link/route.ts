import { body, json, withWorkspace } from "@/lib/api";
import { ClientLinkSchema, createClientLink, revokeClientLink } from "@/lib/services/workspace";

export const POST = withWorkspace(async ({ req, db, ws }) => json(await createClientLink(db, ws, await body(req, ClientLinkSchema))));

export const DELETE = withWorkspace(async ({ db, ws }) => {
  await revokeClientLink(db, ws);
  return json({ ok: true });
});
