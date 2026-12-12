import { fail, json, withWorkspace } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/security/rateLimit";
import { BrokerUploadSchema, brokerCheckForClient, checkBrokerForms, uploadBrokerForm } from "@/lib/services/broker";

const MAX = 5 * 1024 * 1024;

export const GET = withWorkspace(async ({ db, ws }) => {
  const { forms } = await checkBrokerForms(db, ws);
  return json({ forms: brokerCheckForClient(forms) });
});

export const POST = withWorkspace(async ({ req, db, ws }) => {
  if (!rateLimit(`forms:${clientIp(req)}`, 20, 60_000)) return fail("Too many uploads. Wait a minute and try again.", 429);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("Choose a CSV file to upload.");
  if (file.size > MAX) return fail("That file is over 5 MB.");
  const meta = BrokerUploadSchema.parse({ broker: String(form.get("broker") ?? ""), sourceId: String(form.get("sourceId") ?? "") || null });
  return json(await uploadBrokerForm(db, ws, { ...meta, text: await file.text() }));
});
