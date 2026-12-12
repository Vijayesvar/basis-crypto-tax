import { Suspense } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { env, missingLiveKeys } from "@/config/env";
import { Logo } from "@/components/Logo";
import { Eyebrow, Notice } from "@/components/ui";
import { StartWorkspace } from "./StartWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Start | Basis" };

export default function AppHome() {
  const missing = env.mockProviders ? [] : missingLiveKeys();
  return (
    <div className="relative min-h-dvh">
      <div className="bg-grid mask-radial pointer-events-none absolute inset-0" aria-hidden="true" />
      <header className="relative"><div className="mx-auto flex h-16 max-w-5xl items-center px-5 sm:px-8"><Link href="/"><Logo /></Link></div></header>
      <main id="main" className="relative mx-auto max-w-5xl px-5 pb-24 pt-10 sm:px-8 sm:pt-16">
        <div className="max-w-2xl">
          <Eyebrow>Get started</Eyebrow>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Start a workspace</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-muted">A workspace holds your wallets, uploads and answers for one tax year. There&apos;s no account: you get a private link instead. Anyone with the link can open the workspace, so keep it somewhere safe.</p>
        </div>
        {missing.length > 0 && (
          <Notice tone="warn" className="mt-8">
            Live data isn&apos;t set up on this server yet. Missing settings: {missing.join(", ")}. Add them to the environment, or set MOCK_PROVIDERS=true to run with demo data. You can still try the demo.
          </Notice>
        )}
        <Suspense>
          <StartWorkspace liveReady={missing.length === 0} />
        </Suspense>
        <p className="mt-8 flex items-center gap-2 text-sm text-muted"><Lock className="h-3.5 w-3.5" />Read-only. We never ask for keys or hold your crypto.</p>
      </main>
    </div>
  );
}
