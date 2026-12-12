"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Card, Notice, Skeleton } from "@/components/ui";
import { QuestionCard, type Q } from "@/components/app/QuestionsPage";
import { api, isRunning } from "@/components/app/client";

interface View { taxYear: number; clientName: string | null; status: string; questions: Q[] }

/**
 * The page a client opens from their accountant's link. Questions only: no transactions, totals or reports.
 * While answers are being recalculated it keeps the pipeline moving so any follow-up question shows up.
 */
export function ClientQuestions({ id }: { id: string }) {
  const [v, setV] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    try {
      setV(await api<View>(`/api/c/${id}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your questions.");
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!v || !isRunning(v.status)) return;
    const t = setTimeout(async () => {
      if (busy.current) return;
      busy.current = true;
      try { await api(`/api/c/${id}/advance`, { method: "POST" }); } catch { /* shown on next load */ } finally { busy.current = false; await load(); }
    }, 1500);
    return () => clearTimeout(t);
  }, [v, id, load]);

  const open = v?.questions.filter((q) => !q.answer) ?? [];
  const done = v?.questions.filter((q) => q.answer) ?? [];
  const working = v ? isRunning(v.status) : false;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-5"><Logo /><span className="flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" />Private link</span></div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-5 pb-20 pt-8">
        {error && <Notice tone="bad">{error}</Notice>}
        {!v && !error && <div className="space-y-4"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-48" /></div>}
        {v && (
          <>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{v.clientName ? `Hi ${v.clientName}, your` : "Your"} accountant has {open.length || "no"} question{open.length === 1 ? "" : "s"}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">
              They&apos;re preparing your {v.taxYear} crypto taxes and need a few answers only you know. Each takes a few seconds. If you&apos;re not sure, pick &quot;Not sure&quot; and they&apos;ll follow up.
            </p>
            {v.questions.length > 0 && (
              <div className="mt-6 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(done.length / v.questions.length) * 100}%` }} /></div>
                <span className="num text-xs text-muted">{done.length} of {v.questions.length}</span>
              </div>
            )}
            <div className="mt-6 space-y-5">
              {open.map((q, i) => <QuestionCard key={q.id} answerUrl={`/api/c/${id}/questions/${q.id}`} q={q} first={i === 0} onAnswered={load} />)}
              {open.length === 0 && (
                <Card className="flex flex-col items-center px-6 py-12 text-center">
                  <CheckCircle2 className="h-10 w-10 text-accent" />
                  <p className="mt-4 text-lg font-semibold">{working ? "Checking your answers..." : "All done. Thank you."}</p>
                  <p className="mt-1 max-w-sm text-sm text-muted">{working ? "If anything else comes up it will appear here in a moment." : "Your accountant will take it from here. You can close this page."}</p>
                </Card>
              )}
            </div>
            <p className="mt-10 text-xs leading-relaxed text-faint">Basis only reads public wallet addresses and exchange exports. We never ask for keys or seed phrases. Software output, not tax advice.</p>
          </>
        )}
      </main>
    </div>
  );
}
