import { SiteNav } from "./SiteNav";
import { Footer } from "./Footer";
import { Eyebrow } from "@/components/ui";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <SiteNav />
      <main id="main" className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <p className="mb-10 inline-flex rounded-lg border border-warn/20 bg-warn-soft px-4 py-2.5 text-sm font-medium text-warn">Draft. Have a lawyer review before launch.</p>
        <Eyebrow>Legal</Eyebrow>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em]">{title}</h1>
        <div className="mt-12 space-y-5 text-[15px] leading-relaxed [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_p]:text-muted">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
