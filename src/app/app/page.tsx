import { Suspense } from "react";
import Link from "next/link";
import { env, missingLiveKeys } from "@/config/env";
import { Logo } from "@/components/Logo";
import { Notice } from "@/components/ui";
import { StartWorkspace } from "./StartWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Start | Basis" };

export default function AppHome() {
  const missing = env.mockProviders ? [] : missingLiveKeys();
  return (
    <div>
      <header className="border-b border-line"><div className="mx-auto flex h-14 max-w-3xl items-center px-4"><Link href="/"><Logo /></Link></div></header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Start a workspace</h1>
        <p className="mt-3 text-muted">A workspace holds your wallets, uploads and answers for one tax year. There&apos;s no account: you get a private link instead. Anyone with the link can open the workspace, so keep it somewhere safe.</p>
        {missing.length > 0 && (
          <Notice tone="warn" className="mt-6">
            Live data isn&apos;t set up on this server yet. Missing settings: {missing.join(", ")}. Add them to the environment, or set MOCK_PROVIDERS=true to run with demo data. You can still try the demo.
          </Notice>
        )}
        <Suspense>
          <StartWorkspace liveReady={missing.length === 0} />
        </Suspense>
      </main>
    </div>
  );
}
