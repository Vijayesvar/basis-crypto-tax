"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card, CardHeader, Input, Label, Notice, Select } from "@/components/ui";
import { PageHeader, PageSkeleton } from "./Shell";
import { api } from "./client";
import { useWorkspace } from "./WorkspaceContext";

interface S {
  taxYear: number; timezone: string; lotMethod: "FIFO" | "HIFO"; feeTreatment: "adjust" | "ignore"; gasDisposal: boolean;
  wrapTaxable: boolean; depositTaxable: boolean; bridgeAsSelfTransfer: boolean; spamThresholdRecipients: number;
}

const YEARS = Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - i);

export function SettingsPage({ id }: { id: string }) {
  const { refresh } = useWorkspace();
  const router = useRouter();
  const [s, setS] = useState<S | null>(null);
  const [msg, setMsg] = useState<{ tone: "bad" | "accent"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => { void api<{ settings: S }>(`/api/w/${id}/settings`).then((r) => setS(r.settings)); }, [id]);
  if (!s) return <PageSkeleton />;
  const set = <K extends keyof S>(k: K, v: S[K]) => setS({ ...s, [k]: v });

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/w/${id}/settings`, { method: "PUT", json: s });
      await refresh();
      setMsg({ tone: "accent", text: "Saved. Results are being recalculated." });
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Couldn't save." });
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    setBusy(true);
    try {
      await api(`/api/w/${id}`, { method: "DELETE" });
      router.push("/app");
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Couldn't delete." });
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Some crypto tax treatments are debated. Ask your tax professional if unsure." />
      <Card>
      <CardHeader title="Tax treatment" description="Changes recalculate your results and un-approve them." />
      <div className="divide-y divide-line">
        <Row label="Tax year" help="Reports cover this calendar year. Earlier history is still read to work out cost basis.">
          <Select value={s.taxYear} onChange={(e) => set("taxYear", Number(e.target.value))} aria-label="Tax year">{YEARS.map((y) => <option key={y}>{y}</option>)}</Select>
        </Row>
        <Row label="Time zone" help="Used to decide which day and year a transaction falls in.">
          <Input value={s.timezone} onChange={(e) => set("timezone", e.target.value)} className="w-48" aria-label="Time zone" />
        </Row>
        <Row label="Lot method" help="Which purchase is treated as sold first. FIFO sells the oldest first. HIFO sells the most expensive first, which usually lowers gains but needs good records.">
          <Select value={s.lotMethod} onChange={(e) => set("lotMethod", e.target.value as S["lotMethod"])} aria-label="Lot method"><option>FIFO</option><option>HIFO</option></Select>
        </Row>
        <Row label="Trading fees" help="Add fees to cost basis and subtract them from proceeds (common), or ignore them.">
          <Select value={s.feeTreatment} onChange={(e) => set("feeTreatment", e.target.value as S["feeTreatment"])} aria-label="Fee treatment"><option value="adjust">Adjust basis and proceeds</option><option value="ignore">Ignore</option></Select>
        </Row>
        <Toggle label="Treat gas as a disposal" help="Paying a network fee in ETH or SOL spends crypto, which can be a small taxable disposal." value={s.gasDisposal} onChange={(v) => set("gasDisposal", v)} />
        <Toggle label="Wrapping is taxable" help="Off treats ETH to WETH as the same asset. On treats it as a swap." value={s.wrapTaxable} onChange={(v) => set("wrapTaxable", v)} />
        <Toggle label="Staking and lending deposits are taxable" help="Off treats deposits like Lido or Aave as moving your own asset. On treats them as a swap for the receipt token." value={s.depositTaxable} onChange={(v) => set("depositTaxable", v)} />
        <Toggle label="Bridges are own transfers" help="On treats bridging between chains as moving your own crypto, not a sale." value={s.bridgeAsSelfTransfer} onChange={(v) => set("bridgeAsSelfTransfer", v)} />
        <Row label="Spam threshold" help="A token sent to at least this many addresses in one transaction is treated as spam.">
          <Input type="number" min={2} value={s.spamThresholdRecipients} onChange={(e) => set("spamThresholdRecipients", Number(e.target.value) || 20)} className="w-24" aria-label="Spam threshold" />
        </Row>
      </div>
      <div className="flex items-center gap-3 border-t border-line bg-subtle/40 px-6 py-4">
        {msg && <Notice tone={msg.tone} className="flex-1 py-2">{msg.text}</Notice>}
        <Button onClick={save} disabled={busy} className="ml-auto">{busy ? "Saving..." : "Save settings"}</Button>
      </div>
      </Card>

      <Card className="border-bad/25 p-6">
        <h2 className="text-[15px] font-semibold text-bad">Delete workspace</h2>
        <p className="mt-1 text-sm text-muted">Deletes every wallet, upload, answer and report in this workspace. This can&apos;t be undone.</p>
        {confirmDelete ? (
          <div className="mt-4 flex gap-3">
            <Button variant="danger" onClick={del} disabled={busy}>Yes, delete everything</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="secondary" className="mt-4" onClick={() => setConfirmDelete(true)}>Delete workspace</Button>
        )}
      </Card>
    </div>
  );
}

function Row({ label, help, children }: { label: string; help: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:gap-8">
      <div className="flex-1"><Label className="text-sm text-ink">{label}</Label><p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">{help}</p></div>
      {children}
    </div>
  );
}

function Toggle({ label, help, value, onChange }: { label: string; help: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row label={label} help={help}>
      <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${value ? "bg-accent" : "bg-black/15"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </Row>
  );
}
