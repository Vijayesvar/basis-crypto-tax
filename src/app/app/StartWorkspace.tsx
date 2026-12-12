"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <Card className="flex flex-col p-6">
        <h2 className="font-semibold">Try the demo</h2>
        <p className="mt-2 flex-1 text-sm text-muted">A sample year with 4 wallets on Ethereum, Base and Solana plus a Coinbase export. Nothing real is read.</p>
        <Button className="mt-6" onClick={() => start(true)} disabled={busy !== ""}>{busy === "demo" ? "Setting up..." : "Open the demo"}</Button>
      </Card>
      <Card className="flex flex-col p-6">
        <h2 className="font-semibold">Start with your own data</h2>
        <p className="mt-2 flex-1 text-sm text-muted">Add public wallet addresses and exchange CSV exports. We never ask for keys.</p>
        <Button className="mt-6" variant="secondary" onClick={() => start(false)} disabled={busy !== "" || !liveReady}>{busy === "new" ? "Creating..." : "Start a workspace"}</Button>
      </Card>
      {error && <Notice tone="bad" className="sm:col-span-2">{error}</Notice>}
    </div>
  );
}
