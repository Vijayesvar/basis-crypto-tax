import { GENERIC_TEMPLATE } from "@/lib/ingest/csv/types";

export function GET() {
  return new Response(GENERIC_TEMPLATE, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="basis_template.csv"' } });
}
