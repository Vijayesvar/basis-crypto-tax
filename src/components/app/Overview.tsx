"use client";
import { SECRET_MESSAGE } from "@/lib/security/messages";
import Link from "next/link";
import { useRef, useState } from "react";
import { EVM_CHAINS, chainLabel } from "@/config/app";
import { CSV_FORMAT_LABELS, CSV_FORMATS, isVerifiedFormat, type CsvFormat } from "@/config/exchanges";
import { BrokerForms } from "./BrokerForms";
import { ArrowRight, FileUp, Play, RotateCcw, Trash2, Wallet } from "lucide-react";
import { Badge, Button, buttonStyles, Card, CardHeader, Input, Label, Notice, Progress, Select } from "@/components/ui";
import { PageHeader } from "./Shell";
import { api, isRunning, STATUS_TEXT } from "./client";
import { useWorkspace } from "./WorkspaceContext";

const STAGES = ["fetching", "normalizing", "pricing", "classifying", "computing"];

/** Quick client-side hint only. The server checks Bitcoin checksums and rejects anything that looks like a key. */
function detect(v: string): "evm" | "solana" | "bitcoin" | "xpub" | null {
  const s = v.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(s)) return "evm";
  if (/^(xpub|ypub|zpub)/i.test(s)) return "xpub";
  if (/^bc1[02-9ac-hj-np-z]{11,71}$/i.test(s) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(s)) return "bitcoin";
  if (s.length >= 32 && s.length <= 44 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(s)) return "solana";
  return null;
}

export function Overview({ id }: { id: string }) {
  const { ws, refresh } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "bad" | "accent"; text: string } | null>(null);
  if (!ws) return null;
  const running = isRunning(ws.status);
  const stageIdx = STAGES.indexOf(ws.status);
  const pct = ws.progress?.percent ?? (stageIdx >= 0 ? ((stageIdx + 0.5) / STAGES.length) * 100 : 0);

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ tone: "accent", text: ok });
      await refresh();
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  const canRun = !running && ws.status !== "error";
  return (
    <>
      <PageHeader
        title={ws.isDemo ? "Demo workspace" : "Workspace"}
        description="Add wallets and exchange exports, then run. We'll ask only what we can't work out."
        actions={
          <>
            {canRun && (
              <Button onClick={() => act(() => api(`/api/w/${id}/run`, { method: "POST" }))} disabled={busy || ws.sources.length === 0} variant={ws.status === "created" ? "primary" : "secondary"}>
                <Play className="h-4 w-4" />{ws.status === "created" ? "Run" : "Run again"}
              </Button>
            )}
            {ws.counts.questionsWaiting > 0 && <Link href={`/w/${id}/questions`} className={buttonStyles()}>Answer {ws.counts.questionsWaiting} question{ws.counts.questionsWaiting === 1 ? "" : "s"}<ArrowRight className="h-4 w-4" /></Link>}
            {(ws.status === "ready_for_review" || ws.status === "approved") && <Link href={`/w/${id}/review`} className={buttonStyles({ variant: "accent" })}>Review results<ArrowRight className="h-4 w-4" /></Link>}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {ws.setupProblems.length > 0 && (
            <Notice tone="warn">Live data isn&apos;t configured on this server (missing {ws.setupProblems.join(", ")}). Runs will fail until it is.</Notice>
          )}

          <Card className="overflow-hidden">
            <div className="p-6">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-[13px] font-medium text-muted">Status</p>
                <Badge tone={ws.status === "error" ? "bad" : ws.status === "awaiting_answers" ? "warn" : ws.status === "created" ? "neutral" : "accent"} dot>{STATUS_TEXT[ws.status]}</Badge>
              </div>
              {running && (
                <div className="mt-5 space-y-2.5">
                  <Progress value={pct} />
                  <div className="flex justify-between text-sm"><span className="text-muted">{ws.progress?.message || "Working..."}</span><span className="num text-faint">{Math.round(pct)}%</span></div>
                </div>
              )}
              {ws.status === "error" && (
                <div className="mt-5 space-y-3">
                  <Notice tone="bad">{ws.lastError ?? "The run stopped."}</Notice>
                  <Button onClick={() => act(() => api(`/api/w/${id}/retry`, { method: "POST" }))} disabled={busy}><RotateCcw className="h-4 w-4" />Retry</Button>
                </div>
              )}
              {ws.sources.length === 0 && <p className="mt-4 text-sm text-muted">Add a wallet or a CSV export to start.</p>}
            </div>
            <dl className="grid grid-cols-3 divide-x divide-line border-t border-line bg-subtle/40">
              <Stat label="Transactions found" value={ws.counts.transactions} />
              <Stat label="Auto-classified" value={ws.counts.autoClassified} />
              <Stat label="Questions waiting" value={ws.counts.questionsWaiting} highlight={ws.counts.questionsWaiting > 0} />
            </dl>
          </Card>

          <Card>
            <CardHeader title="Sources" description={`${ws.sources.length} connected`} />
            {ws.sources.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <Wallet className="mx-auto h-8 w-8 text-faint" />
                <p className="mt-3 text-sm font-medium">No sources yet</p>
                <p className="mt-1 text-sm text-muted">Add a public wallet address or upload an exchange CSV.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {ws.sources.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-6 py-3.5 text-sm">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-[13px] font-semibold text-ink-2 ring-1 ring-line">{s.address ? (s.chain === "bitcoin" ? "BTC" : (s.chain ?? "?").slice(0, 2).toUpperCase()) : "CSV"}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{s.label}</p>
                      <p className="truncate font-mono text-xs text-faint">{s.address ? `${s.chain ? chainLabel(s.chain) : ""} · ${s.address}` : sourceKindLabel(s.kind, s.format)}</p>
                    </div>
                    {s.fetchDone ? <Badge tone="accent" dot>Read</Badge> : <Badge tone="warn" dot>Not read yet</Badge>}
                    {!running && <Button size="sm" variant="ghost" className="h-9 w-9 px-0" aria-label={`Remove ${s.label}`} onClick={() => act(() => api(`/api/w/${id}/sources/${s.id}`, { method: "DELETE" }))}><Trash2 className="h-4 w-4 text-faint" /></Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <BrokerForms id={id} sources={ws.sources} disabled={running} />
        </div>

        <div className="space-y-6">
          <AddWallet id={id} disabled={running} onDone={(t) => act(async () => {}, t)} onError={(t) => setMsg({ tone: "bad", text: t })} />
          <UploadCsv id={id} disabled={running} onDone={(t) => act(async () => {}, t)} onError={(t) => setMsg({ tone: "bad", text: t })} />
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="px-6 py-5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num mt-1 text-[28px] font-semibold tracking-tight ${highlight ? "text-warn" : ""}`}>{value}</dd>
    </div>
  );
}

function AddWallet({ id, disabled, onDone, onError }: { id: string; disabled: boolean; onDone: (t: string) => void; onError: (t: string) => void }) {
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [chains, setChains] = useState<string[]>([...EVM_CHAINS]);
  const [busy, setBusy] = useState(false);
  const kind = detect(address);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ added: unknown[] }>(`/api/w/${id}/sources`, { method: "POST", json: { address: address.trim(), label: label.trim() || undefined, chains: kind === "evm" ? chains : undefined } });
      setAddress("");
      setLabel("");
      onDone(`Added ${r.added.length} source${r.added.length === 1 ? "" : "s"}. Press Run when you're ready.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Couldn't add that address.";
      // Never leave a private key or seed phrase sitting on screen.
      if (msg === SECRET_MESSAGE) { setAddress(""); setLabel(""); }
      onError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Add a wallet" description="Public address only. Never paste a private key or seed phrase." />
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="space-y-1">
          <Label htmlFor="addr">Address</Label>
          <Input id="addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x..., bc1... or a Solana address" autoComplete="off" spellCheck={false} />
          {address && <p className="text-xs text-muted">{kind === "evm" ? "EVM address" : kind === "solana" ? "Solana address" : kind === "bitcoin" ? "Bitcoin address. Add each address you've used, including change addresses if you know them." : kind === "xpub" ? "Extended public keys aren't supported yet. Add the Bitcoin addresses themselves." : "Not a wallet address yet"}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="lbl">Name (optional)</Label>
          <Input id="lbl" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ledger, MetaMask..." maxLength={60} />
        </div>
        {kind === "evm" && (
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Chains</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {EVM_CHAINS.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={chains.includes(c)} onChange={(e) => setChains(e.target.checked ? [...chains, c] : chains.filter((x) => x !== c))} className="accent-[var(--color-accent)]" />
                  {chainLabel(c)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Button type="submit" disabled={disabled || busy || !address.trim() || (kind === "evm" && chains.length === 0)} className="w-full"><Wallet className="h-4 w-4" />{busy ? "Adding..." : "Add wallet"}</Button>
      </form>
    </Card>
  );
}

function sourceKindLabel(kind: string, format: string | null): string {
  if (format && format in CSV_FORMAT_LABELS) return `${CSV_FORMAT_LABELS[format as CsvFormat].label} CSV`;
  return kind === "csv_coinbase" ? "Coinbase CSV" : "CSV upload";
}

function UploadCsv({ id, disabled, onDone, onError }: { id: string; disabled: boolean; onDone: (t: string) => void; onError: (t: string) => void }) {
  const [format, setFormat] = useState<CsvFormat | "auto">("auto");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = file.current?.files?.[0];
    if (!f) return onError("Choose a CSV file first.");
    const fd = new FormData();
    fd.set("file", f);
    fd.set("format", format);
    fd.set("label", f.name.replace(/\.csv$/i, ""));
    setBusy(true);
    try {
      const r = await api<{ rows: number; formatLabel: string; skippedSummary: string }>(`/api/w/${id}/upload`, { method: "POST", body: fd });
      if (file.current) file.current.value = "";
      onDone(`Read ${r.rows} rows from ${f.name} as ${r.formatLabel}.${r.skippedSummary ? ` Skipped rows that don't change your crypto: ${r.skippedSummary}.` : ""}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Upload an exchange CSV" description="Drop in the raw export. We recognize the exchange from the file. Max 10 MB." />
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="space-y-1">
          <Label htmlFor="csvkind">Format</Label>
          <Select id="csvkind" value={format} onChange={(e) => setFormat(e.target.value as CsvFormat | "auto")} className="w-full">
            <option value="auto">Detect automatically</option>
            {CSV_FORMATS.map((f) => <option key={f} value={f}>{CSV_FORMAT_LABELS[f].label}{isVerifiedFormat(f) ? "" : " (beta)"}</option>)}
          </Select>
          <p className="text-xs leading-relaxed text-muted">{format === "auto"
            ? "Recognizes Coinbase exports, plus Kraken, Gemini, Robinhood, Crypto.com, Binance.US, Cash App, Bitstamp and Uphold in beta."
            : `${CSV_FORMAT_LABELS[format].howTo}${isVerifiedFormat(format) ? "" : " This format is in beta, so check the imported rows closely."}`}</p>
        </div>
        <input ref={file} type="file" accept=".csv,text/csv" aria-label="CSV file" className="block w-full rounded-lg border border-dashed border-line-strong bg-subtle/50 p-3 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink file:shadow-card file:ring-1 file:ring-line" />
        <Button type="submit" variant="secondary" disabled={disabled || busy} className="w-full"><FileUp className="h-4 w-4" />{busy ? "Uploading..." : "Upload"}</Button>
        <a href="/template.csv" download className="block text-xs text-muted underline hover:text-ink">Download the generic CSV template</a>
      </form>
    </Card>
  );
}
