import { SiteNav } from "./SiteNav";
import { Footer } from "./Footer";
import { Eyebrow } from "@/components/ui";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <SiteNav />
      <main id="main" className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        {/* TODO before launch: have a lawyer review the Privacy Policy and Terms. Not shown to visitors. */}
        <Eyebrow>Legal</Eyebrow>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em]">{title}</h1>
        <div className="mt-12 space-y-5 text-[15px] leading-relaxed [&_h2]:mt-12 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_p]:text-muted">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
