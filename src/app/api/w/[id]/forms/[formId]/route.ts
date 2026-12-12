import { json, withWorkspace } from "@/lib/api";
import { removeBrokerForm } from "@/lib/services/broker";

export const DELETE = withWorkspace(async ({ db, ws, params }) => {
  await removeBrokerForm(db, ws, params.formId ?? "");
  return json({ ok: true });
});
