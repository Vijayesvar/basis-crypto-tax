"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, isRunning } from "./client";

export interface WsStatus {
  id: string;
  status: string;
  taxYear: number;
  isDemo: boolean;
  demoMode: boolean;
  progress: { stage?: string; message?: string; percent?: number } | null;
  lastError: string | null;
  approvedAt: string | null;
  reportVersion: number;
  setupProblems: string[];
  sources: { id: string; kind: string; format: string | null; chain: string | null; address: string | null; label: string; fetchDone: boolean }[];
  clientLink: { active: boolean; clientName: string | null };
  counts: { transactions: number; autoClassified: number; questionsWaiting: number };
}

interface Ctx {
  ws: WsStatus | null;
  error: string | null;
  refresh: () => Promise<void>;
  /** Bumped whenever the pipeline moves, so pages can reload their data. */
  tick: number;
}

const WorkspaceCtx = createContext<Ctx | null>(null);

export function useWorkspace(): Ctx {
  const c = useContext(WorkspaceCtx);
  if (!c) throw new Error("useWorkspace outside provider");
  return c;
}

/**
 * Loads workspace status and, while the pipeline is running, drives it forward by calling
 * /advance every 1.5 seconds. Each call does at most ~15 seconds of work on the server.
 */
export function WorkspaceProvider({ id, children }: { id: string; children: React.ReactNode }) {
  const [ws, setWs] = useState<WsStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const busy = useRef(false);
  const last = useRef("");

  const refresh = useCallback(async () => {
    try {
      const s = await api<WsStatus>(`/api/w/${id}`);
      setWs(s);
      setError(null);
      const sig = `${s.status}|${s.reportVersion}|${s.counts.transactions}|${s.counts.questionsWaiting}`;
      if (sig !== last.current) {
        last.current = sig;
        setTick((t) => t + 1);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load this workspace.");
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!ws || !isRunning(ws.status)) return;
    const t = setTimeout(async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        await api(`/api/w/${id}/advance`, { method: "POST" });
      } catch {
        // The next status read shows any error.
      } finally {
        busy.current = false;
        await refresh();
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [ws, id, refresh]);

  return <WorkspaceCtx.Provider value={{ ws, error, refresh, tick }}>{children}</WorkspaceCtx.Provider>;
}
