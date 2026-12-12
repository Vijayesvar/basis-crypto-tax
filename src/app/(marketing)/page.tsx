import Link from "next/link";
import { APP_NAME, PRICING } from "@/config/app";
import { env } from "@/config/env";
import { PROBLEM_STATS } from "@/config/marketing";
import { buttonStyles, Card } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { WaitlistForm } from "@/components/marketing/WaitlistForm";
import { Footer } from "@/components/marketing/Footer";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    title: "Add your wallets and exports.",
    body: "Paste addresses for Ethereum, Base, Arbitrum, Optimism, Polygon and Solana. Upload your Coinbase CSV or our simple template.",
    icon: (
      <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><rect x="4" y="8" width="40" height="30" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M44 18h12v12H44" fill="none" stroke="currentColor" strokeWidth="2.5" /><circle cx="49" cy="24" r="2" fill="currentColor" /></svg>
    ),
  },
  {
    title: "The agent does the reconciliation.",
    body: "It matches transfers between your own wallets, pairs bridges, prices every leg, rebuilds missing cost basis from on-chain history, and classifies each transaction. Every decision comes with a reason.",
    icon: (
      <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><circle cx="14" cy="24" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" /><circle cx="50" cy="24" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M22 20h20M38 16l4 4-4 4M42 28H22M26 24l-4 4 4 4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ),
  },
  {
    title: "You answer what only you know, then approve.",
    body: "Was that 2 ETH a payment, a gift, or a wallet you forgot to add? You decide. Then download your Form 8949 data, income summary and a full audit trail.",
    icon: (
      <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden="true"><rect x="10" y="6" width="36" height="36" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M18 24l6 6 12-12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="M50 14h6M50 24h6M50 34h6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
    ),
  },
];

const DIFFERENT = [
  ["Reasons, not a black box.", "Every transaction shows what happened and why it was classified that way."],
  ["Built for DeFi, not bolted on.", "Swaps, wraps, bridges, liquidity and staking are first-class, with settings for the cases where tax treatment is debated."],
  ["Wallet-by-wallet basis.", "Cost basis is tracked per wallet, the way US rules now require."],
];

const FAQ = [
  ["Is this tax advice?", `No. ${APP_NAME} is software that organizes data you provide. You review and approve the results, and you or your accountant file. If you're unsure about a treatment, ask a tax professional.`],
  ["Do you need my private keys or seed phrase?", "Never. We only read public wallet addresses and the exports you upload. If you paste something that looks like a seed phrase, we refuse it."],
  ["Which countries?", "US first. Others are on the roadmap."],
  ["Which chains?", "Ethereum, Base, Arbitrum, Optimism, Polygon and Solana, plus Coinbase exports and a generic CSV for other exchanges."],
  ["What if the agent gets something wrong?", "You can see and change every decision. Changes recalculate instantly, and the audit trail shows who decided what."],
  ["Can I delete my data?", "Yes, one click in settings deletes the workspace and everything in it."],
];

export default function Landing() {
  const preorder = env.stripePreorderLink;
  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 text-sm">
          <Link href="/"><Logo /></Link>
          <div className="ml-auto hidden items-center gap-6 sm:flex">
            <a href="#how" className="text-muted hover:text-ink">How it works</a>
            <a href="#pricing" className="text-muted hover:text-ink">Pricing</a>
            <a href="#faq" className="text-muted hover:text-ink">FAQ</a>
          </div>
          <Link href="/app?demo=1" className={buttonStyles({ size: "sm", className: "ml-auto sm:ml-0" })}>Try the demo</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:pt-24">
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Your crypto taxes, reconciled by an agent. You answer the questions only you can.</h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">Connect your wallets and exchange exports. {APP_NAME} traces every swap, bridge and transfer, works out your cost basis wallet by wallet, and shows you why it decided each one. Most people answer under ten questions.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/app?demo=1" className={buttonStyles({ size: "lg" })}>Try the demo</Link>
            <a href="#waitlist" className={buttonStyles({ size: "lg", variant: "secondary" })}>Join the waitlist</a>
          </div>
          <p className="mt-4 text-sm text-muted">Read-only. We never ask for keys or hold your crypto.</p>
        </section>

        <section className="border-y border-line bg-surface py-16" aria-labelledby="problem">
          <div className="mx-auto max-w-6xl px-4">
            <h2 id="problem" className="text-2xl font-semibold tracking-tight">The problem</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {PROBLEM_STATS.map((s, i) => (
                <Card key={s.stat} className="p-6">
                  <p className="num text-4xl font-semibold text-accent">{s.stat}<sup className="ml-1 text-sm text-muted">{i + 1}</sup></p>
                  <p className="mt-3 text-sm text-ink">{s.text}</p>
                </Card>
              ))}
            </div>
            <ol className="mt-6 space-y-1 text-xs text-muted">
              {PROBLEM_STATS.map((s, i) => (
                <li key={s.url}>{i + 1}. Source: <a href={s.url} className="underline hover:text-ink" rel="noopener noreferrer" target="_blank">{s.source}</a></li>
              ))}
            </ol>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <div className="text-accent">{s.icon}</div>
                <p className="mt-4 text-sm font-medium text-muted">Step {i + 1}</p>
                <h3 className="mt-1 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-line bg-surface py-16">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-semibold tracking-tight">Why it&apos;s different</h2>
            <div className="mt-8 grid gap-8 sm:grid-cols-3">
              {DIFFERENT.map(([t, b]) => (
                <div key={t}><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm text-muted">{b}</p></div>
              ))}
            </div>
            <ul className="mt-12 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-6 text-sm font-medium">
              {["Read-only access", "No private keys, ever", "You approve every result", "Delete your data anytime"].map((t) => (
                <li key={t} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{t}</li>
              ))}
            </ul>
          </div>
        </section>

        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">Pricing</h2>
          <p className="mt-2 text-muted">{PRICING.label}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {PRICING.tiers.map((t) => (
              <Card key={t.id} className="flex flex-col p-6">
                <h3 className="font-semibold">{t.name}</h3>
                <p className="num mt-2 text-3xl font-semibold">${t.price}<span className="text-base font-normal text-muted">/{t.period}</span></p>
                <ul className="mt-4 flex-1 space-y-1 text-sm text-muted">{t.features.map((f) => <li key={f}>{f}</li>)}</ul>
                {preorder ? (
                  <a href={preorder} className={buttonStyles({ className: "mt-6" })} rel="noopener noreferrer">Pre-order</a>
                ) : (
                  <a href="#waitlist" className={buttonStyles({ variant: "secondary", className: "mt-6" })}>Join waitlist</a>
                )}
              </Card>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">{PRICING.pastYearsNote}</p>
        </section>

        <section id="faq" className="border-t border-line bg-surface py-16 scroll-mt-20">
          <div className="mx-auto max-w-3xl px-4">
            <h2 className="text-2xl font-semibold tracking-tight">FAQ</h2>
            <div className="mt-6 divide-y divide-line">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-4">
                  <summary className="cursor-pointer list-none font-medium marker:hidden">{q}</summary>
                  <p className="mt-2 text-sm text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="waitlist" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">Join the waitlist</h2>
          <p className="mt-2 text-muted">We&apos;ll email you once when it&apos;s ready for your tax year. Nothing else.</p>
          <div className="mt-6"><WaitlistForm /></div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
