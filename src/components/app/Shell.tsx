"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookmarkCheck, CircleHelp, ClipboardCheck, Copy, LayoutDashboard, ListTree, Menu, Settings, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Badge, Button, Notice, Skeleton } from "@/components/ui";
import { cn } from "@/lib/util/cn";
import { STATUS_TEXT, isRunning } from "./client";
import { useWorkspace } from "./WorkspaceContext";

export function Shell({ id, children }: { id: string; children: React.ReactNode }) {
  const { ws, error } = useWorkspace();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const base = `/w/${id}`;
  const tabs = [
    { href: base, label: "Overview", icon: LayoutDashboard },
    { href: `${base}/questions`, label: "Questions", icon: CircleHelp, count: ws?.counts.questionsWaiting },
    { href: `${base}/review`, label: "Review", icon: ClipboardCheck },
    { href: `${base}/transactions`, label: "Transactions", icon: ListTree, count: undefined as number | undefined, total: ws?.counts.transactions },
    { href: `${base}/settings`, label: "Settings", icon: Settings },
  ];
  useEffect(() => setOpen(false), [path]);

  const nav = (
    <nav className="space-y-0.5" aria-label="Workspace">
      {tabs.map((t) => {
        const active = t.href === base ? path === base : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={cn("group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors", active ? "bg-surface font-medium text-ink shadow-card ring-1 ring-line" : "text-muted hover:bg-ink/[0.04] hover:text-ink")}>
            <t.icon className={cn("h-4 w-4", active ? "text-accent" : "text-faint group-hover:text-muted")} />
            {t.label}
            {t.count ? <Badge tone="warn" className="ml-auto px-1.5">{t.count}</Badge> : t.total ? <span className="num ml-auto text-xs text-faint">{t.total}</span> : null}
          </Link>
        );
      })}
    </nav>
  );

  const status = ws && (
    <div className="rounded-lg border border-line bg-surface p-3 shadow-card">
      <p className="text-[11px] font-medium uppercase tracking-wider text-faint">Tax year {ws.taxYear}</p>
      <p className="mt-1.5 flex items-center gap-2 text-sm font-medium" aria-live="polite">
        <span className={cn("h-2 w-2 rounded-full", isRunning(ws.status) ? "animate-pulse bg-accent" : ws.status === "error" ? "bg-bad" : ws.status === "awaiting_answers" ? "bg-[#d98b06]" : ws.status === "created" ? "bg-faint" : "bg-accent")} />
        {STATUS_TEXT[ws.status] ?? ws.status}
      </p>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-subtle/60 px-4 py-5 lg:flex">
        <div className="flex items-center gap-2 px-1.5">
          <Link href="/"><Logo /></Link>
          {ws?.isDemo && <Badge tone="accent" className="ml-auto">Demo</Badge>}
        </div>
        {nav}
        <div className="mt-auto space-y-3">
          {status}
          <p className="px-1.5 text-[11px] leading-relaxed text-faint">Software output, not tax advice.</p>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/"><Logo /></Link>
        {ws?.isDemo && <Badge tone="accent">Demo</Badge>}
        <button className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-ink/5" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && <div className="space-y-4 border-b border-line bg-subtle px-4 py-4 lg:hidden">{nav}{status}</div>}

      <main id="main" className="min-w-0 px-4 py-6 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-6xl">
          <BookmarkBanner id={id} />
          {error ? <Notice tone="bad">{error}</Notice> : ws ? children : <PageSkeleton />}
        </div>
      </main>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      <Skeleton className="h-64" />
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
    <div className="mb-8 flex flex-col gap-4 rounded-xl border border-accent/20 bg-accent-soft/70 p-4 sm:flex-row sm:items-center" role="status">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-accent ring-1 ring-accent/15"><BookmarkCheck className="h-4.5 w-4.5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-accent-ink">Bookmark your private link. It&apos;s the only way back into this workspace.</p>
        <code className="mt-1 block truncate font-mono text-xs text-accent-ink/70">{link}</code>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}><Copy className="h-3.5 w-3.5" />{copied ? "Copied" : "Copy link"}</Button>
        <Button size="sm" variant="ghost" onClick={() => { sessionStorage.removeItem(`ws-link-${id}`); setLink(null); }}>I saved it</Button>
      </div>
    </div>
  );
}
