"use client";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileCheck2 } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/ui";
import { api, usd } from "./client";
import { useWorkspace } from "./WorkspaceContext";

interface Line {
  line: number; asset: string; units: string; dateSold: string; brokerProceeds: string; brokerBasis: string | null; brokerGain: string;
  ours: { proceeds: string; basis: string; gain: string; term: string } | null; gainGap: string | null;
  status: string; statusLabel: string; message: string; box: string | null;
}
interface Form {
  id: string; broker: string; sourceLabel: string | null; pending: boolean;
  totals: { lines: number; matched: number; notFound: number; needsAttention: number; brokerGain: string; ourGainMatched: string; overstatement: string };
  unlisted: { transactionId: string; symbol: string; amount: string; dateLabel: string; proceeds: string }[];
  lines: Line[];
}

/** Review-page comparison of each broker 1099-DA line with the books. Hidden when no form was added. */
export function BrokerCheck({ id }: { id: string }) {
  const { tick } = useWorkspace();
  const [forms, setForms] = useState<Form[] | null>(null);
  const load = useCallback(async () => setForms((await api<{ forms: Form[] }>(`/api/w/${id}/forms`)).forms), [id]);
  useEffect(() => { void load(); }, [load, tick]);
  const ready = forms?.filter((f) => !f.pending) ?? [];
  if (!ready.length) return null;

  return (
    <>
      {ready.map((f) => {
        const over = Number(f.totals.overstatement) > 0;
        return (
          <Card key={f.id}>
            <CardHeader
              title={<span className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-muted" />{f.broker} Form 1099-DA check</span>}
              description={`${f.totals.matched} of ${f.totals.lines} line${f.totals.lines === 1 ? "" : "s"} matched to your records${f.sourceLabel ? ` from ${f.sourceLabel}` : ""}. This check never changes your results; it tells you where the broker's form and your books disagree.`}
            />
            {over && (
              <div className="mx-6 mt-5 rounded-xl bg-accent-soft/70 p-5 ring-1 ring-accent/20">
                <p className="text-[13px] font-medium text-accent-ink">Gain the IRS sees from this 1099-DA vs. your real gain</p>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-1">
                  <p className="num text-2xl font-semibold tracking-[-0.02em] text-ink-2 line-through decoration-bad/60">{usd(f.totals.brokerGain)}</p>
                  <p className="num text-2xl font-semibold tracking-[-0.02em]">{usd(f.totals.ourGainMatched)}</p>
                </div>
                <p className="mt-2 text-sm text-ink-2">Without your cost basis, this form alone would overstate your gains by <span className="num font-semibold">{usd(f.totals.overstatement)}</span>. Your Form 8949 file already uses your basis and the right box.</p>
              </div>
            )}
            <div className="overflow-x-auto p-6">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left text-[11px] uppercase tracking-wider text-faint">
                  <tr className="border-b border-line">
                    <th className="pb-2 pr-3 font-medium">Sale</th>
                    <th className="pb-2 pr-3 text-right font-medium">1099-DA proceeds</th>
                    <th className="pb-2 pr-3 text-right font-medium">1099-DA basis</th>
                    <th className="pb-2 pr-3 text-right font-medium">Your basis</th>
                    <th className="pb-2 pr-3 text-right font-medium">Your gain</th>
                    <th className="pb-2 pr-3 font-medium">8949 box</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {f.lines.map((l) => (
                    <tr key={l.line} className="align-top">
                      <td className="py-3 pr-3"><p className="font-medium">{l.units} {l.asset}</p><p className="text-xs text-muted">{l.dateSold}</p></td>
                      <td className="num py-3 pr-3 text-right">{usd(l.brokerProceeds)}</td>
                      <td className="num py-3 pr-3 text-right">{l.brokerBasis === null ? <span className="text-warn">Not reported</span> : usd(l.brokerBasis)}</td>
                      <td className="num py-3 pr-3 text-right">{l.ours ? usd(l.ours.basis) : <span className="text-faint">None</span>}</td>
                      <td className="num py-3 pr-3 text-right font-medium">{l.ours ? usd(l.ours.gain) : <span className="text-faint">None</span>}</td>
                      <td className="py-3 pr-3">{l.box ? <Badge>{l.box}</Badge> : <span className="text-faint">None</span>}</td>
                      <td className="py-3">
                        <span className={`flex items-center gap-1.5 font-medium ${l.status === "matched" ? "text-accent" : "text-warn"}`}>{l.status === "matched" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}{l.statusLabel}</span>
                        <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">{l.message}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {f.unlisted.length > 0 && (
                <p className="mt-4 text-xs text-muted">
                  Not on this form: {f.unlisted.map((u) => `${u.amount} ${u.symbol} on ${u.dateLabel} (${usd(u.proceeds)})`).join("; ")}. Brokers can leave some sales off; these still go on your Form 8949.
                </p>
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}
