import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Footer } from "./Footer";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <header className="border-b border-line"><div className="mx-auto flex h-14 max-w-3xl items-center px-4"><Link href="/"><Logo /></Link></div></header>
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="mb-6 rounded-md bg-warn-soft px-4 py-3 text-sm font-medium text-warn">Draft. Have a lawyer review before launch.</p>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-ink [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_p]:text-muted">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
