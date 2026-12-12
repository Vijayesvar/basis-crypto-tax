import { ArrowRightLeft, Check, CircleHelp, Layers, Sparkles } from "lucide-react";
import { DEMO_FACTS as F } from "@/config/demoFacts";

const usd = (v: string) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short = (d: string) => d.split(" ").slice(0, 2).join(" ");

/** The demo workspace's review screen. Every number and row comes from DEMO_FACTS, which a test checks against a real demo run. */
export function ProductMock() {
  const { review: r } = F;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-float ring-1 ring-ink/[0.03]">
      <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 rounded-md bg-surface px-2.5 py-0.5 font-mono text-[11px] text-faint ring-1 ring-line">basis / demo workspace / review {F.taxYear}</span>
      </div>
      <div className="grid gap-px bg-line lg:grid-cols-[1fr_300px]">
        <div className="bg-surface p-3.5 sm:p-5">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[["Short-term", usd(r.shortTerm.gain), `${r.shortTerm.disposals} disposals`], ["Long-term", usd(r.longTerm.gain), `${r.longTerm.disposals} disposals`], ["Income", usd(r.income.total), `${r.income.items} items`]].map(([k, v, s]) => (
              <div key={k} className="min-w-0 rounded-lg border border-line p-2.5 sm:p-3">
                <p className="text-[11px] text-muted">{k}</p>
                <p className="num mt-1 truncate text-[15px] font-semibold tracking-tight sm:text-lg">{v}</p>
                <p className="text-[11px] text-faint">{s}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 overflow-hidden rounded-lg border border-line">
            <div className="grid grid-cols-[52px_1fr_auto] gap-3 border-b border-line bg-subtle/60 px-3 py-2 text-[10px] font-medium uppercase tracking-wider text-faint">
              <span>Date</span><span>What moved</span><span>Decided by</span>
            </div>
            {F.rows.map((row) => (
              <div key={row.date + row.what} className="grid grid-cols-[52px_1fr_auto] items-center gap-3 border-b border-line px-3 py-2 text-xs last:border-0">
                <span className="text-faint">{short(row.date)}</span>
                <span className="truncate"><span className="text-ink-2">{row.what}</span> <span className={`ml-1 rounded px-1.5 py-px text-[10px] font-medium ${row.conf === null ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent-ink"}`}>{row.category}</span></span>
                <span className="num text-[11px] text-muted">{row.conf === null ? "Not sure" : `${row.by} · ${row.conf}%`}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-3 bg-subtle/50 p-4">
          <div className="rounded-lg border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-medium text-warn"><CircleHelp className="h-3.5 w-3.5" /> Question {F.question.position} of {F.questions}</div>
            <p className="mt-2 text-[13px] font-medium leading-snug">{F.question.prompt}</p>
            <div className="mt-3 space-y-1.5 text-xs">
              {F.question.options.map((o, i) => (
                <div key={o} className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${i === 1 ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-ink-2"}`}>
                  <span className={`h-3 w-3 rounded-full border ${i === 1 ? "border-[4px] border-accent" : "border-line-strong"}`} />{o}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-medium text-accent"><Sparkles className="h-3.5 w-3.5" /> Why it decided</div>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">{F.why.rationale}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-muted">
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5"><ArrowRightLeft className="h-3 w-3" />Rule {F.why.rule}</span>
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5"><Layers className="h-3 w-3" />FIFO lot from {F.why.lot}</span>
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5 text-accent-ink"><Check className="h-3 w-3" />Gain {usd(F.why.gain)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
