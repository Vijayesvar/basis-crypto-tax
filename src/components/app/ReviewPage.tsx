"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DISCLAIMER } from "@/config/app";
import { Badge, Button, buttonStyles, Card, Notice } from "@/components/ui";
import { api, isRunning, usd } from "./client";
import { useWorkspace } from "./WorkspaceContext";

interface Line { proceeds: string; basis: string; gain: string; lines: number }
interface Review {
  taxYear: number; status: string; approvedAt: string | null;
  money: { shortTerm: Line; longTerm: Line; income: { total: string; lines: number }; basisUnknown: { count: number; proceeds: string } };
  biggest: { id: string; date: string; summary: string; category: string; decidedBy: string; rationale: string; impact: string; effect: string }[];
  warnings: { unknownBasis: string[]; notSure: { prompt: string; answer: string }[]; missingPriceZero: string[]; other: string[] };
  counts: { transactions: number; autoClassified: number; answeredByUser: number; notSure: number; basisUnknownEvents: number };
}

export function ReviewPage({ id }: { id: string }) {
  const { ws, tick, refresh } = useWorkspace();
  const [r, setR] = useState<Review | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => setR(await api<Review>(`/api/w/${id}/summary`)), [id]);
  useEffect(() => { void load(); }, [load, tick]);

  if (!ws || !r) return <p className="text-muted">Loading...</p>;
  if (ws.reportVersion === 0) {
    return <Card className="p-6"><p>No results yet. {isRunning(ws.status) ? "The run is still going." : "Run the workspace first."}</p><Link href={`/w/${id}`} className={buttonStyles({ className: "mt-4", variant: "secondary" })}>Back to overview</Link></Card>;
  }
  const ready = ws.status === "ready_for_review";
  const approved = ws.status === "approved";
  const w = r.warnings;
  const warnCount = w.unknownBasis.length + w.notSure.length + w.missingPriceZero.length + w.other.length;

  async function doApprove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/w/${id}/approve`, { method: "POST", json: { acknowledged: ack } });
      await refresh();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't approve.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Review {r.taxYear}</h1>
          <p className="mt-1 text-sm text-muted">Software output, not tax advice. Check the biggest items and the warnings, then approve.</p>
        </div>
        {approved && <Badge tone="accent" className="ml-auto">Approved {r.approvedAt ? new Date(r.approvedAt).toLocaleDateString() : ""}</Badge>}
      </div>
      {!ready && !approved && (
        <Notice tone="warn">{ws.counts.questionsWaiting > 0 ? <>There are {ws.counts.questionsWaiting} open questions. These numbers will change when you answer them. <Link href={`/w/${id}/questions`} className="underline">Answer them</Link></> : "Results are being recalculated."}</Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <MoneyCard title="Short-term" l={r.money.shortTerm} />
        <MoneyCard title="Long-term" l={r.money.longTerm} />
        <Card className="p-5">
          <h2 className="text-sm font-medium text-muted">Income</h2>
          <p className="num mt-2 text-2xl font-semibold">{usd(r.money.income.total)}</p>
          <p className="mt-1 text-xs text-muted">{r.money.income.lines} item{r.money.income.lines === 1 ? "" : "s"}: airdrops, staking and rewards</p>
        </Card>
      </div>
      <p className="text-sm text-muted">{r.counts.transactions} transactions. {r.counts.autoClassified} classified automatically, {r.counts.answeredByUser} answered by you, {r.counts.notSure} answered &quot;Not sure&quot;.</p>

      <Card className="p-6">
        <h2 className="font-semibold">Biggest decisions</h2>
        <p className="mt-1 text-sm text-muted">The five transactions that move your numbers most.</p>
        <ul className="mt-4 divide-y divide-line">
          {r.biggest.map((b) => (
            <li key={b.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">{b.date}</span>
                <Badge>{b.category}</Badge>
                <span className="text-xs text-muted">decided by {b.decidedBy}</span>
                <span className="num ml-auto font-medium">{b.effect || usd(b.impact)}</span>
              </div>
              <p className="mt-1">{b.summary}</p>
              <p className="mt-1 text-muted">{b.rationale}</p>
            </li>
          ))}
          {r.biggest.length === 0 && <li className="py-3 text-sm text-muted">No taxable events in {r.taxYear}.</li>}
        </ul>
        <Link href={`/w/${id}/transactions`} className="mt-2 inline-block text-sm underline">See every transaction</Link>
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold">Warnings {warnCount > 0 && <Badge tone="warn" className="ml-1">{warnCount}</Badge>}</h2>
        {warnCount === 0 ? <p className="mt-2 text-sm text-muted">None.</p> : (
          <div className="mt-3 space-y-4 text-sm">
            {w.unknownBasis.length > 0 && <WarnList title="Cost basis unknown, counted as $0 (you may overpay)" items={w.unknownBasis} />}
            {w.notSure.length > 0 && <WarnList title='You answered "Not sure", so the cautious default was used' items={w.notSure.map((n) => `${n.prompt} → ${n.answer}`)} />}
            {w.missingPriceZero.length > 0 && <WarnList title="No price found, valued at $0" items={w.missingPriceZero} />}
            {w.other.length > 0 && <WarnList title="Other" items={w.other} />}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold">Downloads</h2>
        {!approved && <p className="mt-1 text-sm text-muted">Downloads before approval are marked DRAFT.</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          {[["form8949", "Form 8949 data (CSV)"], ["income", "Income summary (CSV)"], ["audit", "Audit trail (CSV)"], ["summary", "Summary (JSON)"]].map(([t, l]) => (
            <a key={t} href={`/api/w/${id}/reports/${t}`} className={buttonStyles({ variant: "secondary", size: "sm" })} download>{l}</a>
          ))}
        </div>
      </Card>

      {!approved && (
        <Card className="p-6">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 accent-[var(--color-accent)]" disabled={!ready} />
            I reviewed these results. I understand this is software output, not tax advice.
          </label>
          {error && <Notice tone="bad" className="mt-4">{error}</Notice>}
          <Button className="mt-4" disabled={!ready || !ack || busy} onClick={doApprove}>{busy ? "Approving..." : "Approve results"}</Button>
        </Card>
      )}
      <p className="text-xs text-muted">{DISCLAIMER}</p>
    </div>
  );
}

function MoneyCard({ title, l }: { title: string; l: Line }) {
  return (
    <Card className="p-5">
      <h2 className="text-sm font-medium text-muted">{title} gain or loss</h2>
      <p className={`num mt-2 text-2xl font-semibold ${l.gain.startsWith("-") ? "text-bad" : ""}`}>{usd(l.gain)}</p>
      <p className="num mt-1 text-xs text-muted">Proceeds {usd(l.proceeds)} · Basis {usd(l.basis)} · {l.lines} lines</p>
    </Card>
  );
}

function WarnList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="font-medium text-warn">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">{items.map((i, n) => <li key={n}>{i}</li>)}</ul>
    </div>
  );
}
