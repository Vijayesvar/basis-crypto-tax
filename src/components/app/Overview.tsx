"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { EVM_CHAINS, chainLabel } from "@/config/app";
import { Badge, Button, buttonStyles, Card, Input, Label, Notice, Progress, Select } from "@/components/ui";
import { api, isRunning, STATUS_TEXT } from "./client";
import { useWorkspace } from "./WorkspaceContext";

const STAGES = ["fetching", "normalizing", "pricing", "classifying", "computing"];

function detect(v: string): "evm" | "solana" | null {
  const s = v.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(s)) return "evm";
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

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        {ws.setupProblems.length > 0 && (
          <Notice tone="warn">Live data isn&apos;t configured on this server (missing {ws.setupProblems.join(", ")}). Runs will fail until it is.</Notice>
        )}

        <Card className="p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">{STATUS_TEXT[ws.status]}</h2>
            {ws.status === "approved" && <Badge tone="accent">Approved</Badge>}
          </div>
          {running && (
            <div className="mt-4 space-y-2">
              <Progress value={pct} />
              <p className="text-sm text-muted">{ws.progress?.message || "Working..."}</p>
            </div>
          )}
          {ws.status === "error" && (
            <div className="mt-4 space-y-3">
              <Notice tone="bad">{ws.lastError ?? "The run stopped."}</Notice>
              <Button onClick={() => act(() => api(`/api/w/${id}/retry`, { method: "POST" }))} disabled={busy}>Retry</Button>
            </div>
          )}
          <dl className="mt-6 grid grid-cols-3 gap-4 text-center">
            <Stat label="Transactions found" value={ws.counts.transactions} />
            <Stat label="Auto-classified" value={ws.counts.autoClassified} />
            <Stat label="Questions waiting" value={ws.counts.questionsWaiting} />
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            {(ws.status === "created" || (!running && ws.status !== "error")) && (
              <Button onClick={() => act(() => api(`/api/w/${id}/run`, { method: "POST" }))} disabled={busy || ws.sources.length === 0} variant={ws.status === "created" ? "primary" : "secondary"}>
                {ws.status === "created" ? "Run" : "Run again"}
              </Button>
            )}
            {ws.counts.questionsWaiting > 0 && <Link href={`/w/${id}/questions`} className={buttonStyles()}>Answer {ws.counts.questionsWaiting} question{ws.counts.questionsWaiting === 1 ? "" : "s"}</Link>}
            {(ws.status === "ready_for_review" || ws.status === "approved") && <Link href={`/w/${id}/review`} className={buttonStyles()}>Review results</Link>}
          </div>
          {ws.sources.length === 0 && <p className="mt-3 text-sm text-muted">Add a wallet or a CSV export to start.</p>}
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">Sources</h2>
          {ws.sources.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing added yet.</p> : (
            <ul className="mt-4 divide-y divide-line">
              {ws.sources.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{s.label}</p>
                    <p className="truncate text-xs text-muted">{s.address ? `${s.chain ? chainLabel(s.chain) : ""} · ${s.address}` : s.kind === "csv_coinbase" ? "Coinbase CSV" : "CSV upload"}</p>
                  </div>
                  {s.fetchDone ? <Badge>Read</Badge> : <Badge tone="warn">Not read yet</Badge>}
                  {!running && <Button size="sm" variant="ghost" aria-label={`Remove ${s.label}`} onClick={() => act(() => api(`/api/w/${id}/sources/${s.id}`, { method: "DELETE" }))}>Remove</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </div>

      <div className="space-y-6">
        <AddWallet id={id} disabled={running} onDone={(t) => act(async () => {}, t)} onError={(t) => setMsg({ tone: "bad", text: t })} />
        <UploadCsv id={id} disabled={running} onDone={(t) => act(async () => {}, t)} onError={(t) => setMsg({ tone: "bad", text: t })} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-bg px-2 py-3">
      <dd className="num text-2xl font-semibold">{value}</dd>
      <dt className="mt-1 text-xs text-muted">{label}</dt>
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
      onError(e instanceof Error ? e.message : "Couldn't add that address.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="font-semibold">Add a wallet</h2>
      <p className="mt-1 text-xs text-muted">Public address only. Never paste a private key or seed phrase.</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="space-y-1">
          <Label htmlFor="addr">Address</Label>
          <Input id="addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x... or a Solana address" autoComplete="off" spellCheck={false} />
          {address && <p className="text-xs text-muted">{kind === "evm" ? "EVM address" : kind === "solana" ? "Solana address" : "Not a wallet address yet"}</p>}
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
        <Button type="submit" disabled={disabled || busy || !address.trim() || (kind === "evm" && chains.length === 0)} className="w-full">{busy ? "Adding..." : "Add wallet"}</Button>
      </form>
    </Card>
  );
}

function UploadCsv({ id, disabled, onDone, onError }: { id: string; disabled: boolean; onDone: (t: string) => void; onError: (t: string) => void }) {
  const [kind, setKind] = useState("csv_coinbase");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const f = file.current?.files?.[0];
    if (!f) return onError("Choose a CSV file first.");
    const fd = new FormData();
    fd.set("file", f);
    fd.set("kind", kind);
    fd.set("label", f.name.replace(/\.csv$/i, ""));
    setBusy(true);
    try {
      const r = await api<{ rows: number }>(`/api/w/${id}/upload`, { method: "POST", body: fd });
      if (file.current) file.current.value = "";
      onDone(`Read ${r.rows} rows from ${f.name}.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="font-semibold">Upload an exchange CSV</h2>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="space-y-1">
          <Label htmlFor="csvkind">Format</Label>
          <Select id="csvkind" value={kind} onChange={(e) => setKind(e.target.value)} className="w-full">
            <option value="csv_coinbase">Coinbase transaction history</option>
            <option value="csv_generic">Generic template</option>
          </Select>
        </div>
        <input ref={file} type="file" accept=".csv,text/csv" aria-label="CSV file" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-line file:bg-surface file:px-3 file:py-1.5" />
        <Button type="submit" variant="secondary" disabled={disabled || busy} className="w-full">{busy ? "Uploading..." : "Upload"}</Button>
        <a href="/template.csv" download className="block text-xs text-muted underline hover:text-ink">Download the generic CSV template</a>
      </form>
    </Card>
  );
}
