"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, buttonStyles, Card, Input, Label, Notice } from "@/components/ui";
import { api, usd } from "./client";
import { useWorkspace } from "./WorkspaceContext";

interface Opt { value: string; label: string; input?: "address" | "usd" | "usd_optional" | "date_usd"; notSure?: boolean; explain?: string }
interface Q {
  id: string; kind: string; prompt: string; options: Opt[]; answer: { label: string; notSure?: boolean } | null;
  tx: { date: string; chain: string; explorer: string | null; legs: { direction: string; amount: string; symbol: string; valueUsd: string | null }[] } | null;
}

export function QuestionsPage({ id }: { id: string }) {
  const { tick, refresh } = useWorkspace();
  const [qs, setQs] = useState<Q[] | null>(null);
  const [showAnswered, setShowAnswered] = useState(false);

  const load = useCallback(async () => setQs((await api<{ questions: Q[] }>(`/api/w/${id}/questions`)).questions), [id]);
  useEffect(() => { void load(); }, [load, tick]);

  if (!qs) return <p className="text-muted">Loading...</p>;
  const open = qs.filter((q) => !q.answer);
  const done = qs.filter((q) => q.answer);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Questions</h1>
        <p className="mt-1 text-muted">{open.length ? `${open.length} left. Most important first. If you don't know, pick "Not sure" and we'll use the cautious default.` : "Nothing left to answer."}</p>
      </div>
      {open.length === 0 && (
        <Card className="p-6">
          <p>All answered. We&apos;ll recalculate and the results will be ready for review shortly.</p>
          <Link href={`/w/${id}/review`} className={buttonStyles({ className: "mt-4" })}>Go to review</Link>
        </Card>
      )}
      {open.map((q, i) => <QuestionCard key={q.id} id={id} q={q} first={i === 0} onAnswered={async () => { await load(); await refresh(); }} />)}
      {done.length > 0 && (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setShowAnswered(!showAnswered)}>{showAnswered ? "Hide" : "Show"} {done.length} answered</Button>
          {showAnswered && (
            <ul className="mt-3 space-y-2">
              {done.map((q) => (
                <li key={q.id} className="rounded-md border border-line bg-surface px-4 py-3 text-sm">
                  <p className="text-muted">{q.prompt}</p>
                  <p className="mt-1 font-medium">{q.answer!.label} {q.answer!.notSure && <Badge tone="warn">Not sure</Badge>}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function QuestionCard({ id, q, first, onAnswered }: { id: string; q: Q; first: boolean; onAnswered: () => Promise<void> }) {
  const [choice, setChoice] = useState<string>("");
  const [input, setInput] = useState<{ address?: string; usd?: string; date?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opt = q.options.find((o) => o.value === choice);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!opt) return;
    setBusy(true);
    setError(null);
    const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v && v.trim())) as typeof input;
    try {
      await api(`/api/w/${id}/questions/${q.id}`, { method: "POST", json: { value: opt.value, input: Object.keys(clean).length ? clean : undefined } });
      await onAnswered();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that answer.");
      setBusy(false);
    }
  }

  return (
    <Card className={first ? "border-accent/40 p-6 shadow-sm" : "p-6"}>
      <form onSubmit={submit}>
        <fieldset>
          <legend className="font-medium">{q.prompt}</legend>
          {q.tx && (
            <div className="mt-3 rounded-md bg-bg px-3 py-2 text-xs text-muted">
              {q.tx.date} · {q.tx.chain}
              {q.tx.legs.map((l, i) => <span key={i}> · {l.direction === "out" ? "sent" : "received"} {l.amount} {l.symbol}{l.valueUsd ? ` (${usd(l.valueUsd)})` : ""}</span>)}
              {q.tx.explorer && <> · <a href={q.tx.explorer} target="_blank" rel="noopener noreferrer" className="underline">View on explorer</a></>}
            </div>
          )}
          <div className="mt-4 space-y-2">
            {q.options.map((o) => (
              <label key={o.value} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 text-sm ${choice === o.value ? "border-accent bg-accent-soft" : "border-line hover:bg-bg"}`}>
                <input type="radio" name={`q-${q.id}`} value={o.value} checked={choice === o.value} onChange={() => setChoice(o.value)} className="mt-0.5 accent-[var(--color-accent)]" />
                <span>
                  {o.label}
                  {o.notSure && o.explain && <span className="mt-0.5 block text-xs text-muted">{o.explain}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {opt?.input === "address" && (
          <div className="mt-4 space-y-1"><Label htmlFor={`a-${q.id}`}>Wallet address (leave blank to use the one above)</Label><Input id={`a-${q.id}`} value={input.address ?? ""} onChange={(e) => setInput({ ...input, address: e.target.value })} autoComplete="off" spellCheck={false} /></div>
        )}
        {(opt?.input === "usd" || opt?.input === "usd_optional") && (
          <div className="mt-4 space-y-1"><Label htmlFor={`u-${q.id}`}>{opt.input === "usd" ? "Amount in USD" : "Amount in USD (optional)"}</Label><Input id={`u-${q.id}`} inputMode="decimal" placeholder="1200.50" value={input.usd ?? ""} onChange={(e) => setInput({ ...input, usd: e.target.value.replace(/[$,\s]/g, "") })} /></div>
        )}
        {opt?.input === "date_usd" && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label htmlFor={`d-${q.id}`}>Date bought</Label><Input id={`d-${q.id}`} type="date" value={input.date ?? ""} onChange={(e) => setInput({ ...input, date: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor={`u-${q.id}`}>Total paid in USD</Label><Input id={`u-${q.id}`} inputMode="decimal" placeholder="1700" value={input.usd ?? ""} onChange={(e) => setInput({ ...input, usd: e.target.value.replace(/[$,\s]/g, "") })} /></div>
          </div>
        )}
        {error && <Notice tone="bad" className="mt-4">{error}</Notice>}
        <Button type="submit" className="mt-4" disabled={!opt || busy}>{busy ? "Saving..." : "Save answer"}</Button>
      </form>
    </Card>
  );
}
