"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileCheck2, FileUp, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, Label, Notice, Select } from "@/components/ui";
import { api, usd } from "./client";
import { useWorkspace, type WsStatus } from "./WorkspaceContext";

interface FormSummary { id: string; broker: string; sourceLabel: string | null; pending: boolean; totals: { lines: number; matched: number; needsAttention: number; overstatement: string } }

/** Upload a broker's Form 1099-DA (as CSV) so we can check it against the books. Results show on the Review page. */
export function BrokerForms({ id, sources, disabled }: { id: string; sources: WsStatus["sources"]; disabled: boolean }) {
  const { tick, refresh } = useWorkspace();
  const csvSources = sources.filter((s) => !s.address);
  const [forms, setForms] = useState<FormSummary[] | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [broker, setBroker] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "bad" | "accent"; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => setForms((await api<{ forms: FormSummary[] }>(`/api/w/${id}/forms`)).forms), [id]);
  useEffect(() => { void load(); }, [load, tick]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = file.current?.files?.[0];
    if (!f) return setMsg({ tone: "bad", text: "Choose the 1099-DA CSV first." });
    const src = csvSources.find((s) => s.id === sourceId);
    const fd = new FormData();
    fd.set("file", f);
    fd.set("broker", broker.trim() || src?.label || "");
    fd.set("sourceId", sourceId);
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ lines: number }>(`/api/w/${id}/forms`, { method: "POST", body: fd });
      if (file.current) file.current.value = "";
      setMsg({ tone: "accent", text: `Read ${r.lines} line${r.lines === 1 ? "" : "s"}. See how they compare on the Review page.` });
      await load(); await refresh();
    } catch (err) {
      setMsg({ tone: "bad", text: err instanceof Error ? err.message : "Upload failed." });
    } finally { setBusy(false); }
  }

  async function remove(formId: string) {
    setBusy(true);
    try { await api(`/api/w/${id}/forms/${formId}`, { method: "DELETE" }); await load(); await refresh(); } finally { setBusy(false); }
  }

  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-muted" />Broker Form 1099-DA</span>}
        description="Exchanges now send the IRS a 1099-DA. Many report proceeds with no cost basis, which makes gains look bigger than they are. Add the form and we check every line against your records."
      />
      {forms && forms.length > 0 && (
        <ul className="divide-y divide-line border-b border-line">
          {forms.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-6 py-3.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{f.broker} 1099-DA</p>
                <p className="text-xs text-muted">{f.totals.lines} line{f.totals.lines === 1 ? "" : "s"}{f.sourceLabel ? ` · checked against ${f.sourceLabel}` : " · checked against all sources"}</p>
              </div>
              {f.pending ? <Badge dot>Checked after your run</Badge> : f.totals.needsAttention > 0 ? <Badge tone="warn" dot>{f.totals.needsAttention} to check</Badge> : f.totals.matched > 0 ? <Badge tone="accent" dot>Matches</Badge> : null}
              {Number(f.totals.overstatement) > 0 && <span className="hidden text-xs text-muted sm:inline">Overstates by {usd(f.totals.overstatement)}</span>}
              {!disabled && <Button size="sm" variant="ghost" className="h-9 w-9 px-0" aria-label={`Remove ${f.broker} 1099-DA`} onClick={() => remove(f.id)} disabled={busy}><Trash2 className="h-4 w-4 text-faint" /></Button>}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid gap-4 p-6 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="bf-src">Which exchange is it from?</Label>
          <Select id="bf-src" value={sourceId} onChange={(e) => setSourceId(e.target.value)} className="w-full">
            <option value="">Check against all sources</option>
            {csvSources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="bf-name">Broker name</Label>
          <Input id="bf-name" value={broker} onChange={(e) => setBroker(e.target.value)} placeholder={csvSources.find((s) => s.id === sourceId)?.label ?? "Coinbase"} maxLength={60} />
        </div>
        <input ref={file} type="file" accept=".csv,text/csv" aria-label="1099-DA CSV file" className="block w-full rounded-lg border border-dashed border-line-strong bg-subtle/50 p-3 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink file:shadow-card file:ring-1 file:ring-line sm:col-span-2" />
        {msg && <Notice tone={msg.tone} className="sm:col-span-2">{msg.text}</Notice>}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" variant="secondary" disabled={disabled || busy}><FileUp className="h-4 w-4" />{busy ? "Reading..." : "Add 1099-DA"}</Button>
          <a href="/1099da-template.csv" download className="text-xs text-muted underline hover:text-ink">Only have a PDF? Copy its lines into our template</a>
        </div>
      </form>
    </Card>
  );
}
