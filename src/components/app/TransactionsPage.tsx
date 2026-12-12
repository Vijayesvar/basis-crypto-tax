"use client";
import { useCallback, useEffect, useState } from "react";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/tax/types";
import { ExternalLink, Search, X } from "lucide-react";
import { Badge, Button, Card, Input, Notice, Select, Skeleton } from "@/components/ui";
import { PageHeader } from "./Shell";
import { api, usd } from "./client";
import { useWorkspace } from "./WorkspaceContext";

interface Leg { direction: string; amount: string; symbol: string; valueUsd: string | null; wallet: string; counterparty: string | null; priceSource: string | null }
interface Row {
  id: string; date: string; dateLabel: string; timeLabel: string; chain: string; txHash: string; explorer: string | null; summary: string; category: string; categoryLabel: string;
  decidedBy: string; notSureDefault?: boolean; ruleId: string | null; model: string | null; confidence: number; rationale: string; usdImpact: string; effect: string;
  answer: string | null; wallets: string[]; legs: Leg[]; fee: string | null;
}

const PAGE = 50;

export function TransactionsPage({ id }: { id: string }) {
  const { tick, refresh } = useWorkspace();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState<Row | null>(null);

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), pageSize: String(PAGE) });
    if (q) sp.set("q", q);
    if (cat) sp.set("category", cat);
    const r = await api<{ total: number; rows: Row[] }>(`/api/w/${id}/transactions?${sp}`);
    setRows(r.rows);
    setTotal(r.total);
    setOpen((o) => (o ? r.rows.find((x) => x.id === o.id) ?? o : o));
  }, [id, page, q, cat]);
  useEffect(() => { const t = setTimeout(() => void load(), 200); return () => clearTimeout(t); }, [load, tick]);

  return (
    <div>
      <PageHeader title="Transactions" description="Every transaction, how it was classified, and why. Click a row for details or to change it." />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input placeholder="Search by asset, wallet, hash..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="pl-9" aria-label="Search transactions" />
        </div>
        <Select value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Filter by category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </Select>
        <span className="ml-auto self-center text-sm text-muted">{total} transactions</span>
      </div>
      <Card className="overflow-x-auto">
        {!rows && <div className="space-y-2 p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>}
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-subtle/60 text-left text-[11px] uppercase tracking-wider text-faint">
            <tr><th className="px-4 py-2.5 font-medium">Date</th><th className="px-4 py-2.5 font-medium">Where</th><th className="px-4 py-2.5 font-medium">What moved</th><th className="px-4 py-2.5 font-medium">Category</th><th className="px-4 py-2.5 font-medium">Decided by</th><th className="px-4 py-2.5 text-right font-medium">USD</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows?.map((r) => (
              <tr key={r.id} onClick={() => setOpen(r)} className={`cursor-pointer transition-colors hover:bg-subtle/70 ${open?.id === r.id ? "bg-accent-soft/50" : ""}`} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpen(r)}>
                <td className="num whitespace-nowrap px-4 py-3 text-muted">{r.dateLabel}</td>
                <td className="whitespace-nowrap px-4 py-3">{r.chain}</td>
                <td className="px-4 py-3 font-medium text-ink-2">{r.summary}</td>
                <td className="whitespace-nowrap px-4 py-3"><Badge dot tone={r.category === "unknown" || r.notSureDefault ? "warn" : r.category === "spam" ? "neutral" : "accent"}>{r.categoryLabel}</Badge></td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{r.decidedBy}{(r.decidedBy === "Rule" || r.decidedBy === "AI") && r.confidence ? ` · ${Math.round(r.confidence * 100)}%` : ""}</td>
                <td className="num whitespace-nowrap px-4 py-3 text-right">{usd(r.usdImpact)}</td>
              </tr>
            ))}
            {rows?.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No transactions match.</td></tr>}
          </tbody>
        </table>
      </Card>
      {total > PAGE && (
        <div className="flex items-center gap-3 text-sm">
          <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-muted">Page {page} of {Math.ceil(total / PAGE)}</span>
          <Button size="sm" variant="secondary" disabled={page * PAGE >= total} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      {open && <Drawer id={id} row={open} onClose={() => setOpen(null)} onChanged={async () => { await refresh(); await load(); }} />}
    </div>
  );
}

function Drawer({ id, row, onClose, onChanged }: { id: string; row: Row; onClose: () => void; onChanged: () => Promise<void> }) {
  const [cat, setCat] = useState(row.category);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setCat(row.category), [row]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/w/${id}/transactions/${row.id}/classification`, { method: "POST", json: { category: cat } });
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-night/40 backdrop-blur-[2px]" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="Transaction details" className="h-full w-full max-w-lg animate-[rise_0.25s_ease-out] overflow-y-auto border-l border-line bg-surface p-6 shadow-float sm:p-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div>
            <p className="text-sm text-muted">{row.dateLabel}, {row.timeLabel} · {row.chain}</p>
            <h2 className="mt-1 text-lg font-semibold">{row.summary}</h2>
          </div>
          <Button variant="ghost" size="sm" className="ml-auto h-9 w-9 px-0" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></Button>
        </div>

        <section className="mt-7 border-t border-line pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-faint">Why</h3>
          <p className="mt-1 text-sm text-muted">{row.rationale || "Not classified yet."}</p>
          <p className="mt-2 text-xs text-muted">{row.notSureDefault
            ? "Decided by the conservative default, because you answered \"Not sure\". Change it below if you know what it was."
            : <>Decided by {row.ruleId ? `rule ${row.ruleId}` : row.model ? `AI (${row.model})` : row.decidedBy === "You" ? "you" : row.decidedBy.toLowerCase()}{row.ruleId || row.model ? `, confidence ${Math.round(row.confidence * 100)}%` : ""}.</>}</p>
          {row.answer && <p className="mt-1 text-xs text-muted">Your answer: {row.answer}</p>}
        </section>

        {row.effect && (
          <section className="mt-7 border-t border-line pt-6">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-faint">Tax effect</h3>
            <p className="mt-1 text-sm">{row.effect}</p>
          </section>
        )}

        <section className="mt-7 border-t border-line pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-faint">Movements</h3>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line text-sm">
            {row.legs.map((l, i) => (
              <li key={i} className="px-3 py-2">
                <div className="flex gap-2"><span className={l.direction === "in" ? "text-accent" : "text-bad"}>{l.direction === "in" ? "In" : "Out"}</span><span className="num">{l.amount} {l.symbol}</span><span className="num ml-auto text-muted">{l.valueUsd ? usd(l.valueUsd) : l.priceSource === "missing" ? "no price" : ""}</span></div>
                <p className="truncate text-xs text-muted">{l.wallet}{l.counterparty ? ` · ${l.direction === "in" ? "from" : "to"} ${l.counterparty}` : ""}</p>
              </li>
            ))}
          </ul>
          {row.fee && <p className="mt-2 text-xs text-muted">Network fee: {row.fee}</p>}
          {row.explorer && <a href={row.explorer} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-muted underline underline-offset-2 hover:text-ink">View on explorer<ExternalLink className="h-3 w-3" /></a>}
        </section>

        <section className="mt-7 border-t border-line pt-6">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-faint">Change category</h3>
          <div className="mt-2 flex gap-2">
            <Select value={cat} onChange={(e) => setCat(e.target.value)} className="flex-1" aria-label="Category">
              {CATEGORIES.filter((c) => c !== "unknown" || row.category === "unknown").map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
            </Select>
            <Button onClick={save} disabled={busy || cat === row.category || cat === "unknown"}>{busy ? "Saving..." : "Save"}</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Changes recalculate your results and are recorded in the audit trail.</p>
          {error && <Notice tone="bad" className="mt-3">{error}</Notice>}
        </section>
      </aside>
    </div>
  );
}
