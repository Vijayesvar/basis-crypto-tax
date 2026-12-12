import Link from "next/link";
import { APP_NAME } from "@/config/app";
import { Logo } from "@/components/Logo";

const COLS = [
  { title: "Product", links: [["How it works", "/#how"], ["1099-DA check", "/#1099-da"], ["For accountants", "/#accountants"], ["Security", "/#security"], ["Pricing", "/#pricing"], ["Try the demo", "/app?demo=1"]] },
  { title: "Resources", links: [["FAQ", "/#faq"], ["CSV template", "/template.csv"], ["1099-DA template", "/1099da-template.csv"], ["Join waitlist", "/#waitlist"]] },
  { title: "Legal", links: [["Privacy", "/privacy"], ["Terms", "/terms"]] },
];

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">A read-only crypto tax agent. Reconciles your wallets and exchange exports and asks only what it can&apos;t know.</p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-semibold">{c.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map(([l, h]) => <li key={l}><Link href={h!} className="text-muted transition-colors hover:text-ink">{l}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-faint sm:flex-row sm:px-8">
          <span>&copy; {new Date().getFullYear()} {APP_NAME}. Software output, not tax advice.</span>
          <span className="sm:ml-auto">US tax year support. Read-only by design.</span>
        </div>
      </div>
    </footer>
  );
}
