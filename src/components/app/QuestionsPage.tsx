"use client";
import { SECRET_MESSAGE } from "@/lib/security/messages";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, ExternalLink } from "lucide-react";
import { Badge, Button, buttonStyles, Card, Input, Label, Notice } from "@/components/ui";
import { PageHeader, PageSkeleton } from "./Shell";
import { api, usd } from "./client";
import { useWorkspace } from "./WorkspaceContext";

export interface Opt { value: string; label: string; input?: "address" | "usd" | "usd_optional" | "date_usd"; notSure?: boolean; explain?: string }
export interface Q {
  id: string; kind: string; prompt: string; options: Opt[]; answer: { label: string; notSure?: boolean } | null;
  tx: { date: string; day?: string; chain: string; explorer: string | null; legs: { direction: string; amount: string; symbol: string; valueUsd: string | null }[] } | null;
}

export function QuestionsPage({ id }: { id: string }) {
  const { tick, refresh } = useWorkspace();
  const [qs, setQs] = useState<Q[] | null>(null);
  const [showAnswered, setShowAnswered] = useState(false);

  const load = useCallback(async () => setQs((await api<{ questions: Q[] }>(`/api/w/${id}/questions`)).questions), [id]);
  useEffect(() => { void load(); }, [load, tick]);

  if (!qs) return <PageSkeleton />;
  const open = qs.filter((q) => !q.answer);
  const done = qs.filter((q) => q.answer);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Questions" description={open.length ? `${open.length} left, most important first. If you don't know, pick "Not sure" and we'll use the cautious default.` : "Nothing left to answer."} />
      {qs.length > 0 && (
        <div className="mb-6 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(done.length / qs.length) * 100}%` }} /></div>
          <span className="num text-xs text-muted">{done.length} of {qs.length} answered</span>
        </div>
      )}
      <div className="space-y-5">
      {open.length === 0 && (
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <CheckCircle2 className="h-10 w-10 text-accent" />
          <p className="mt-4 text-lg font-semibold">All answered</p>
          <p className="mt-1 text-sm text-muted">We&apos;ll recalculate and the results will be ready for review shortly.</p>
          <Link href={`/w/${id}/review`} className={buttonStyles({ className: "mt-6" })}>Go to review<ArrowRight className="h-4 w-4" /></Link>
        </Card>
      )}
      {open.map((q, i) => <QuestionCard key={q.id} answerUrl={`/api/w/${id}/questions/${q.id}`} q={q} first={i === 0} onAnswered={async () => { await load(); await refresh(); }} />)}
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
    </div>
  );
}

export function QuestionCard({ answerUrl, q, first, onAnswered }: { answerUrl: string; q: Q; first: boolean; onAnswered: () => Promise<void> }) {
  const [choice, setChoice] = useState<string>("");
  const [input, setInput] = useState<{ address?: string; usd?: string; date?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opt = q.options.find((o) => o.value === choice);
  const dateError = opt?.input === "date_usd" && input.date && q.tx?.day && input.date > q.tx.day
    ? `The purchase date has to be on or before the sale on ${q.tx.date}.` : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!opt) return;
    if (dateError) { setError(dateError); return; }
    setBusy(true);
    setError(null);
    const clean = Object.fromEntries(Object.entries(input).filter(([, v]) => v && v.trim())) as typeof input;
    try {
      await api(answerUrl, { method: "POST", json: { value: opt.value, input: Object.keys(clean).length ? clean : undefined } });
      await onAnswered();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Couldn't save that answer.";
      if (msg === SECRET_MESSAGE) setInput((v) => ({ ...v, address: "" }));
      setError(msg);
      setBusy(false);
    }
  }

  return (
    <Card className={first ? "p-6 shadow-raised ring-1 ring-accent/25 sm:p-7" : "p-6 sm:p-7"}>
      <form onSubmit={submit}>
        <fieldset>
          <legend className="text-[17px] font-semibold leading-snug tracking-tight">{q.prompt}</legend>
          {q.tx && (
            <div className="mt-3 flex flex-wrap items-center gap-x-1 rounded-lg bg-subtle px-3 py-2 text-xs text-muted ring-1 ring-line">
              {q.tx.date} · {q.tx.chain}
              {q.tx.legs.map((l, i) => <span key={i}> · {l.direction === "out" ? "sent" : "received"} {l.amount} {l.symbol}{l.valueUsd ? ` (${usd(l.valueUsd)})` : ""}</span>)}
              {q.tx.explorer && <> · <a href={q.tx.explorer} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-ink">View on explorer<ExternalLink className="h-3 w-3" /></a></>}
            </div>
          )}
          <div className="mt-4 space-y-2">
            {q.options.map((o) => (
              <label key={o.value} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 text-sm transition-colors ${choice === o.value ? "border-accent bg-accent-soft/70 ring-1 ring-accent/30" : "border-line hover:border-line-strong hover:bg-subtle/60"}`}>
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
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`d-${q.id}`}>Date bought</Label>
              <Input id={`d-${q.id}`} name="purchase-date" type="date" max={q.tx?.day} min="2009-01-03" aria-describedby={`dh-${q.id}`} aria-invalid={dateError ? true : undefined}
                value={input.date ?? ""} onChange={(e) => setInput({ ...input, date: e.target.value })} />
              <p id={`dh-${q.id}`} className="text-xs text-muted">{q.tx?.date ? `On or before the sale on ${q.tx.date}.` : "Roughly is fine."}</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`u-${q.id}`}>Total paid in USD</Label>
              <Input id={`u-${q.id}`} name="total-paid-usd" aria-label="Total paid in USD" inputMode="decimal" placeholder="e.g. 1700" aria-describedby={`uh-${q.id}`}
                value={input.usd ?? ""} onChange={(e) => setInput({ ...input, usd: e.target.value.replace(/[$,\s]/g, "") })} />
              <p id={`uh-${q.id}`} className="text-xs text-muted">Include any fees you paid.</p>
            </div>
          </div>
        )}
        {(error || dateError) && <Notice tone="bad" className="mt-4" role="alert">{error ?? dateError}</Notice>}
        <Button type="submit" className="mt-5" disabled={!opt || busy}>{busy ? "Saving..." : "Save answer"}</Button>
      </form>
    </Card>
  );
}
