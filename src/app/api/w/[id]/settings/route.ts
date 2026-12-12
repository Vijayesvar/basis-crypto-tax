import { body, json, withWorkspace } from "@/lib/api";
import { settingsOf } from "@/lib/services/data";
import { SettingsSchema, updateSettings } from "@/lib/services/workspace";

export const GET = withWorkspace(async ({ ws }) => json({ settings: settingsOf(ws) }));

export const PUT = withWorkspace(async ({ req, db, ws }) => {
  const s = await body(req, SettingsSchema);
  await updateSettings(db, ws, s);
  return json({ ok: true });
});
