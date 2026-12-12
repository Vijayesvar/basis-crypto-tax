import { FORM_1099DA_TEMPLATE } from "@/lib/ingest/form1099da";

export function GET() {
  return new Response(FORM_1099DA_TEMPLATE, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="form_1099da_template.csv"' } });
}
