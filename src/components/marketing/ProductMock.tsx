import { ArrowRightLeft, Check, CircleHelp, Layers, Sparkles } from "lucide-react";

/** A static rendering of the real review screen, using numbers from the demo workspace. */
export function ProductMock() {
  const rows = [
    { d: "Aug 15", what: "in 50,000 BONKISH", cat: "Airdrop income", by: "AI", conf: "90%" },
    { d: "Jul 10", what: "out 4 SOL · in 600.5 USDC", cat: "Swap", by: "Rule R7", conf: "95%" },
    { d: "Jul 2", what: "out 10 SOL → Phantom", cat: "Own transfer", by: "Rule R3", conf: "97%" },
    { d: "Jun 12", what: "out 1.5 ETH", cat: "Sell", by: "Rule R6", conf: "99%" },
    { d: "Mar 5", what: "out 0.3 ETH · in 0.3 stETH", cat: "Stake / deposit", by: "AI", conf: "95%" },
  ];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-float ring-1 ring-ink/[0.03]">
      <div className="flex items-center gap-2 border-b border-line bg-subtle/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 rounded-md bg-surface px-2.5 py-0.5 font-mono text-[11px] text-faint ring-1 ring-line">basis / demo workspace / review 2025</span>
      </div>
      <div className="grid gap-px bg-line lg:grid-cols-[1fr_300px]">
        <div className="bg-surface p-3.5 sm:p-5">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[["Short-term", "$127.94", "14 lines"], ["Long-term", "$0.00", "0 lines"], ["Income", "$1,028.50", "3 items"]].map(([k, v, s]) => (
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
            {rows.map((r) => (
              <div key={r.d} className="grid grid-cols-[52px_1fr_auto] items-center gap-3 border-b border-line px-3 py-2 text-xs last:border-0">
                <span className="text-faint">{r.d}</span>
                <span className="truncate"><span className="text-ink-2">{r.what}</span> <span className="ml-1 rounded bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent-ink">{r.cat}</span></span>
                <span className="num text-[11px] text-muted">{r.by} · {r.conf}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-3 bg-subtle/50 p-4">
          <div className="rounded-lg border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-medium text-warn"><CircleHelp className="h-3.5 w-3.5" /> Question 1 of 4</div>
            <p className="mt-2 text-[13px] font-medium leading-snug">On 20 May you sent 0.4 ETH ($1,000) to 0xb0b0…0003. What was this?</p>
            <div className="mt-3 space-y-1.5 text-xs">
              {["Payment for something", "A gift", "My other wallet", "Not sure"].map((o, i) => (
                <div key={o} className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${i === 0 ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-ink-2"}`}>
                  <span className={`h-3 w-3 rounded-full border ${i === 0 ? "border-[4px] border-accent" : "border-line-strong"}`} />{o}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-[11px] font-medium text-accent"><Sparkles className="h-3.5 w-3.5" /> Why it decided</div>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">Swapped 0.5 ETH ($1,400.00) for 1,399.12 USDC on Uniswap Universal Router.</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-muted">
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5"><ArrowRightLeft className="h-3 w-3" />Rule R7</span>
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5"><Layers className="h-3 w-3" />FIFO lot 2024-11-04</span>
              <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5 text-accent-ink"><Check className="h-3 w-3" />Gain $186.30</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
