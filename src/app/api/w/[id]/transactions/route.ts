import { json, withWorkspace } from "@/lib/api";
import { listTransactions } from "@/lib/services/workspace";

export const GET = withWorkspace(async ({ req, db, ws }) => {
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(sp.get("pageSize") ?? 50) || 50));
  return json(await listTransactions(db, ws, { q: sp.get("q") ?? undefined, category: sp.get("category") ?? undefined, page, pageSize }));
});
