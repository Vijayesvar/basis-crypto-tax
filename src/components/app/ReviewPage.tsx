"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DISCLAIMER } from "@/config/app";
import { AlertTriangle, ArrowRight, CheckCircle2, Download, FileJson, FileSpreadsheet } from "lucide-react";
import { Badge, Button, buttonStyles, Card, CardHeader, Notice } from "@/components/ui";
import { PageHeader, PageSkeleton } from "./Shell";
import { BrokerCheck } from "./BrokerCheck";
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

  if (!ws || !r) return <PageSkeleton />;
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
      <PageHeader title={`Review ${r.taxYear}`} description="Software output, not tax advice. Check the biggest items and the warnings, then approve."
        actions={approved ? <Badge tone="accent" dot className="px-2.5 py-1 text-sm">Approved {r.approvedAt ? new Date(r.approvedAt).toLocaleDateString() : ""}</Badge> : undefined} />
      {!ready && !approved && (
        <Notice tone="warn">{ws.counts.questionsWaiting > 0 ? <>There are {ws.counts.questionsWaiting} open questions. These numbers will change when you answer them. <Link href={`/w/${id}/questions`} className="underline">Answer them</Link></> : "Results are being recalculated."}</Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <MoneyCard title="Short-term" l={r.money.shortTerm} />
        <MoneyCard title="Long-term" l={r.money.longTerm} />
        <Card className="p-6">
          <h2 className="text-[13px] font-medium text-muted">Income</h2>
          <p className="num mt-2 text-[32px] font-semibold tracking-[-0.03em]">{usd(r.money.income.total)}</p>
          <p className="mt-1 text-xs text-muted">{r.money.income.lines} item{r.money.income.lines === 1 ? "" : "s"}: airdrops, staking and rewards</p>
        </Card>
      </div>
      <p className="text-sm text-muted">{r.counts.transactions} transactions. {r.counts.autoClassified} classified automatically, {r.counts.answeredByUser} answered by you, {r.counts.notSure} answered &quot;Not sure&quot;.</p>

      <Card>
        <CardHeader title="Biggest decisions" description="The five transactions that move your numbers most." action={<Link href={`/w/${id}/transactions`} className={buttonStyles({ variant: "secondary", size: "sm" })}>All transactions<ArrowRight className="h-3.5 w-3.5" /></Link>} />
        <ul className="divide-y divide-line">
          {r.biggest.map((b) => (
            <li key={b.id} className="px-6 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">{b.date}</span>
                <Badge>{b.category}</Badge>
                <span className="text-xs text-muted">decided by {b.decidedBy}</span>
                <span className="num ml-auto font-medium text-ink-2">{b.effect || usd(b.impact)}</span>
              </div>
              <p className="mt-1.5 font-medium">{b.summary}</p>
              <p className="mt-1 text-muted">{b.rationale}</p>
            </li>
          ))}
          {r.biggest.length === 0 && <li className="px-6 py-4 text-sm text-muted">No taxable events in {r.taxYear}.</li>}
        </ul>
      </Card>

      <Card>
        <CardHeader title={<span className="flex items-center gap-2">Warnings {warnCount > 0 && <Badge tone="warn">{warnCount}</Badge>}</span>} />
        {warnCount === 0 ? <p className="flex items-center gap-2 px-6 py-5 text-sm text-muted"><CheckCircle2 className="h-4 w-4 text-accent" />No warnings.</p> : (
          <div className="space-y-5 px-6 py-5 text-sm">
            {w.unknownBasis.length > 0 && <WarnList title="Cost basis unknown, counted as $0 (you may overpay)" items={w.unknownBasis} />}
            {w.notSure.length > 0 && <WarnList title='You answered "Not sure", so the cautious default was used' items={w.notSure.map((n) => `${n.prompt} → ${n.answer}`)} />}
            {w.missingPriceZero.length > 0 && <WarnList title="No price found, valued at $0" items={w.missingPriceZero} />}
            {w.other.length > 0 && <WarnList title="Other" items={w.other} />}
          </div>
        )}
      </Card>

      <BrokerCheck id={id} />

      <Card>
        <CardHeader title="Downloads" description={approved ? "Final reports for your records and your accountant. Final downloads are free during early access." : "Preview everything now. Drafts are marked DRAFT until you approve, so nothing gets filed by accident. Forgot a wallet? Add it, run again and approve the new version."} />
        <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-5">
          {[["form8949", "Form 8949 data", "CSV"], ["income", "Income summary", "CSV"], ["audit", "Audit trail", "CSV"], ["reconciliation", "1099-DA check", "CSV"], ["summary", "Summary", "JSON"]].map(([t, l, f]) => (
            <a key={t} href={`/api/w/${id}/reports/${t}`} download className="group flex items-center gap-3 rounded-lg border border-line p-3.5 transition-colors hover:border-line-strong hover:bg-subtle/60">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-subtle ring-1 ring-line">{f === "JSON" ? <FileJson className="h-4 w-4 text-muted" /> : <FileSpreadsheet className="h-4 w-4 text-muted" />}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{l}</span><span className="text-xs text-faint">{f}{approved ? "" : " · Draft"}</span></span>
              <Download className="h-4 w-4 text-faint transition-colors group-hover:text-ink" />
            </a>
          ))}
        </div>
      </Card>

      {!approved && (
        <Card className="border-ink/10 p-6 shadow-raised">
          <h2 className="text-[15px] font-semibold">Approve results</h2>
          <p className="mt-1 text-sm text-muted">Approving locks this version and removes the DRAFT mark from downloads. Changing anything later un-approves it.</p>
          <label className="mt-5 flex items-start gap-3 rounded-lg bg-subtle/70 p-3.5 text-sm ring-1 ring-line">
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
    <Card className="p-6">
      <h2 className="text-[13px] font-medium text-muted">{title} gain or loss</h2>
      <p className={`num mt-2 text-[32px] font-semibold tracking-[-0.03em] ${l.gain.startsWith("-") ? "text-bad" : ""}`}>{usd(l.gain)}</p>
      <p className="num mt-1 text-xs text-muted">Proceeds {usd(l.proceeds)} · Basis {usd(l.basis)} · {l.lines} lines</p>
    </Card>
  );
}

function WarnList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="flex items-center gap-2 font-medium text-warn"><AlertTriangle className="h-4 w-4" />{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-10 text-muted">{items.map((i, n) => <li key={n}>{i}</li>)}</ul>
    </div>
  );
}
