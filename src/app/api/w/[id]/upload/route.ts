import { fail, json, withWorkspace } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/security/rateLimit";
import { uploadCsv } from "@/lib/services/workspace";

const MAX = 10 * 1024 * 1024;

export const POST = withWorkspace(async ({ req, db, ws }) => {
  if (!rateLimit(`upload:${clientIp(req)}`, 20, 60_000)) return fail("Too many uploads. Wait a minute and try again.", 429);
  const form = await req.formData();
  const file = form.get("file");
  const kind = form.get("kind") === "csv_generic" ? "csv_generic" : "csv_coinbase";
  const label = String(form.get("label") ?? "").slice(0, 60);
  if (!(file instanceof File)) return fail("Choose a CSV file to upload.");
  if (file.size > MAX) return fail("That file is over 10 MB.");
  const text = await file.text();
  const r = await uploadCsv(db, ws.id, { kind, label, text });
  return json(r);
});
