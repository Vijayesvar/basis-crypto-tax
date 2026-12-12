"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, FlaskConical, Wallet } from "lucide-react";
import { Button, Card, Notice } from "@/components/ui";
import { api } from "@/components/app/client";

export function StartWorkspace({ liveReady }: { liveReady: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState<"" | "new" | "demo">("");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function start(demo: boolean) {
    setBusy(demo ? "demo" : "new");
    setError(null);
    try {
      const { id, token } = await api<{ id: string; token: string }>("/api/workspaces", { method: "POST", json: { demo } });
      sessionStorage.setItem(`ws-link-${id}`, `${window.location.origin}/w/${id}?k=${token}`);
      router.push(`/w/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start a workspace.");
      setBusy("");
    }
  }

  useEffect(() => {
    if (params.get("demo") === "1" && !started.current) {
      started.current = true;
      void start(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  return (
    <div className="mt-10 grid gap-4 md:grid-cols-2">
      <Card className="flex flex-col p-7 shadow-raised ring-1 ring-accent/20">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-accent/15"><FlaskConical className="h-5 w-5" /></span>
        <h2 className="mt-6 text-lg font-semibold tracking-tight">Try the demo</h2>
        <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">A sample 2025 with wallets on Ethereum, Base, Solana and Bitcoin, a Coinbase export and its Form 1099-DA. Nothing real is read.</p>
        <Button size="lg" className="mt-7" onClick={() => start(true)} disabled={busy !== ""}>{busy === "demo" ? "Setting up..." : <>Open the demo<ArrowRight className="h-4 w-4" /></>}</Button>
      </Card>
      <Card className="flex flex-col p-7">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-subtle text-ink-2 ring-1 ring-line"><Wallet className="h-5 w-5" /></span>
        <h2 className="mt-6 text-lg font-semibold tracking-tight">Start with your own data</h2>
        <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">Add public wallet addresses and exchange CSV exports. We never ask for keys.</p>
        <Button size="lg" className="mt-7" variant="secondary" onClick={() => start(false)} disabled={busy !== "" || !liveReady}>{busy === "new" ? "Creating..." : liveReady ? "Start a workspace" : "Not available yet"}</Button>
      </Card>
      {error && <Notice tone="bad" className="md:col-span-2">{error}</Notice>}
    </div>
  );
}
