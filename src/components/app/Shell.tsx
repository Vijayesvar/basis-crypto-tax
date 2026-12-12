"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Badge, Button, Notice } from "@/components/ui";
import { cn } from "@/lib/util/cn";
import { STATUS_TEXT, isRunning } from "./client";
import { useWorkspace } from "./WorkspaceContext";

export function Shell({ id, children }: { id: string; children: React.ReactNode }) {
  const { ws, error } = useWorkspace();
  const path = usePathname();
  const base = `/w/${id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/questions`, label: "Questions", count: ws?.counts.questionsWaiting },
    { href: `${base}/review`, label: "Review" },
    { href: `${base}/transactions`, label: "Transactions" },
    { href: `${base}/settings`, label: "Settings" },
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link href="/"><Logo /></Link>
          {ws?.isDemo && <Badge tone="accent">Demo</Badge>}
          {ws && (
            <span className="ml-auto flex items-center gap-2 text-sm text-muted" aria-live="polite">
              {isRunning(ws.status) && <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />}
              {STATUS_TEXT[ws.status] ?? ws.status} · {ws.taxYear}
            </span>
          )}
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4" aria-label="Workspace">
          {tabs.map((t) => {
            const active = t.href === base ? path === base : path.startsWith(t.href);
            return (
              <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
                className={cn("flex items-center gap-2 border-b-2 px-3 py-3 text-sm whitespace-nowrap", active ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>
                {t.label}
                {t.count ? <Badge tone="warn">{t.count}</Badge> : null}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <BookmarkBanner id={id} />
        {error ? <Notice tone="bad">{error}</Notice> : ws ? children : <p className="text-muted">Loading...</p>}
      </main>
    </div>
  );
}

function BookmarkBanner({ id }: { id: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setLink(sessionStorage.getItem(`ws-link-${id}`));
  }, [id]);
  if (!link) return null;
  return (
    <Notice tone="accent" className="mb-6">
      <p className="font-medium">Bookmark this private link. It&apos;s the only way back into this workspace.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="max-w-full truncate rounded bg-surface px-2 py-1 text-xs text-ink">{link}</code>
        <Button size="sm" variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</Button>
        <Button size="sm" variant="ghost" onClick={() => { sessionStorage.removeItem(`ws-link-${id}`); setLink(null); }}>I saved it</Button>
      </div>
    </Notice>
  );
}
