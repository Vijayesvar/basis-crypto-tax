import {
  ArrowRight, ArrowRightLeft, BadgeCheck, Briefcase, Check, CircleHelp, Download, Eye, FileCheck2, FileSpreadsheet, KeyRound, Layers,
  ListChecks, Lock, ScrollText, Send, ShieldCheck, Smartphone, Sparkles, Trash2, Wallet,
} from "lucide-react";
import { BETA_EXCHANGE_NAMES, VERIFIED_EXCHANGE_NAMES } from "@/config/exchanges";
import { DEMO_FACTS } from "@/config/demoFacts";
import { APP_NAME, PRICING } from "@/config/app";
import { env } from "@/config/env";
import { PROBLEM_STATS } from "@/config/marketing";
import { buttonStyles, Eyebrow } from "@/components/ui";
import { SiteNav } from "@/components/marketing/SiteNav";
import { ProductMock } from "@/components/marketing/ProductMock";
import { DemoButton } from "@/components/marketing/DemoButton";
import { RevealOnScroll } from "@/components/marketing/Reveal";
import { WaitlistForm } from "@/components/marketing/WaitlistForm";
import { Footer } from "@/components/marketing/Footer";

export const dynamic = "force-dynamic";

const CHAINS = ["Bitcoin", "Ethereum", "Solana", "Base", "Arbitrum", "Optimism", "Polygon"];

const money = (v: string) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const B = DEMO_FACTS.broker;

const STEPS = [
  {
    n: "01", icon: Wallet, title: "Add your wallets and exports.",
    body: `Paste public addresses for Bitcoin, Ethereum, Solana and four Ethereum networks. Drop in your raw ${VERIFIED_EXCHANGE_NAMES.join(", ")} export as it is, with no reformatting. ${BETA_EXCHANGE_NAMES.length} more exchange formats are in beta.`,
    visual: (
      <div className="space-y-2">
        {[["MetaMask", "0xa11c…000a", "Ethereum, Base"], ["Cold storage", "bc1qvf…7eq6", "Bitcoin"], ["Phantom", "Phan…1111", "Solana"], ["Coinbase", "coinbase.csv", "Detected"]].map(([n, a, c]) => (
          <div key={n} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-card">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-subtle font-semibold text-ink-2">{n![0]}</span>
            <span className="font-medium">{n}</span><span className="font-mono text-faint">{a}</span><span className="ml-auto text-muted">{c}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: "02", icon: ArrowRightLeft, title: "The agent does the reconciliation.",
    body: "It matches transfers between your own wallets, pairs bridges, prices every leg, rebuilds missing cost basis from on-chain history, and classifies each transaction. Every decision comes with a reason.",
    visual: (
      <div className="space-y-2 text-xs">
        {[["Own transfer", "2 ETH Coinbase → MetaMask matched", "R3"], ["Bridge", "1,000 USDC Ethereum → Base paired", "R4"], ["Wrap", "0.2 ETH → 0.2 WETH, basis carried", "R5"], ["Swap", "0.5 ETH → 1,399.12 USDC priced", "R7"]].map(([c, t, r]) => (
          <div key={t} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 shadow-card">
            <Check className="h-3.5 w-3.5 shrink-0 text-accent" /><span className="truncate text-ink-2">{t}</span>
            <span className="ml-auto shrink-0 rounded bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent-ink">{c}</span><span className="font-mono text-[10px] text-faint">{r}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: "03", icon: ListChecks, title: "You answer what only you know, then approve.",
    body: "Was that 0.4 ETH a payment, a gift, or a wallet you forgot to add? You decide, or pick Not sure. Then download your Form 8949 data, income summary and a full audit trail.",
    visual: (
      <div className="space-y-2 text-xs">
        <div className="rounded-lg border border-line bg-surface p-3 shadow-card">
          <p className="font-medium">Did you get these 1,200 BASED tokens from a project airdrop or reward?</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{["Airdrop income", "Other income", "Gift received", "Not sure"].map((o, i) => <span key={o} className={`rounded-md border px-2 py-1 ${i === 0 ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-muted"}`}>{o}</span>)}</div>
        </div>
        {["form8949_2025.csv", "audit_trail_2025.csv", "form1099da_check_2025.csv"].map((f) => (
          <div key={f} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 shadow-card"><FileSpreadsheet className="h-3.5 w-3.5 text-muted" /><span className="font-mono">{f}</span><Download className="ml-auto h-3.5 w-3.5 text-faint" /></div>
        ))}
      </div>
    ),
  },
];

const FEATURES = [
  { icon: Sparkles, title: "Reasons, not a black box.", body: "Every transaction shows what happened and why it was classified that way: the rule or model, its confidence, and the tax effect.", wide: true },
  { icon: Layers, title: "Wallet-by-wallet basis.", body: "Cost basis is tracked per wallet, the way US rules now require. FIFO or HIFO, your choice." },
  { icon: ArrowRightLeft, title: "Built for DeFi, not bolted on.", body: "Swaps, wraps, bridges, liquidity and staking are first-class, with settings for the cases where tax treatment is debated." },
  { icon: CircleHelp, title: "Questions, not spreadsheets.", body: `You only answer what your records can't show. The demo's ${DEMO_FACTS.transactions} transactions need ${DEMO_FACTS.questions} answers. Every question has a Not sure option with a cautious default.` },
  { icon: ScrollText, title: "A full audit trail.", body: "Who decided what, when, and why. Export it next to your Form 8949 data for your accountant.", wide: true },
];

const SECURITY = [
  { icon: Eye, title: "Read-only access", body: "Public addresses and CSV files. No signing, no custody, no exchange API keys." },
  { icon: KeyRound, title: "No private keys, ever", body: "Anything that looks like a seed phrase or private key is refused and never stored or logged." },
  { icon: BadgeCheck, title: "You approve every result", body: "Preview every calculation before you lock your final filing. Found a forgotten wallet? Add it, run again and approve the new version." },
  { icon: Trash2, title: "Delete your data anytime", body: "One click deletes the workspace and everything in it." },
];

const TIER_NOTES: Record<string, string> = {
  starter: "For a simple year on one or two wallets.",
  defi: "For active on-chain users across chains.",
  heavy: "For high-volume traders and bots.",
};

const FAQ = [
  ["Is this tax advice?", `No. ${APP_NAME} is software that organizes data you provide. You review and approve the results, and you or your accountant file. If you're unsure about a treatment, ask a tax professional.`],
  ["Do you need my private keys or seed phrase?", "Never. We only read public wallet addresses and the exports you upload. If you paste something that looks like a seed phrase, we refuse it."],
  ["Which countries?", "US first. Others are on the roadmap."],
  ["Which chains and exchanges?", `Bitcoin, Ethereum, Solana, Base, Arbitrum, Optimism and Polygon by public address. Raw CSV exports from ${VERIFIED_EXCHANGE_NAMES.join(", ")}, the format the demo runs on. ${BETA_EXCHANGE_NAMES.slice(0, -1).join(", ")} and ${BETA_EXCHANGE_NAMES.at(-1)} are in beta: they follow each exchange's documented format, but we haven't run real customer exports through them yet, so check those results closely. Anything else works with a simple template.`],
  ["What is Form 1099-DA, and why does it matter?", "It's the new form exchanges send to you and the IRS. Forms for 2025 sales report gross proceeds only. Cost basis reporting starts with 2026 sales of crypto bought in 2026 in the same account, so anything you moved in from a wallet or bought earlier still shows no basis. Without your basis, the IRS sees the whole sale as gain. We match each line to your records and put it in the right Form 8949 box."],
  ["Do I pay before I see results?", "No. Connecting, running the agent, answering questions and reviewing your numbers is free. You pay only when you want the final, approved files."],
  ["I'm an accountant. Can my clients use this?", "Yes. Set up a workspace for each client, add their addresses and exports, then send them a private link. They answer the questions on their phone, and you get the Form 8949 data, the 1099-DA check and the audit trail."],
  ["What if the agent gets something wrong?", "You can see and change every decision. Changes recalculate instantly, and the audit trail shows who decided what."],
  ["Can I delete my data?", "Yes, one click in settings deletes the workspace and everything in it."],
];

function FeatureCard({ f, i }: { f: (typeof FEATURES)[number]; i: number }) {
  return (
    <div className={`reveal rounded-2xl border border-line bg-surface p-7 shadow-card transition-shadow hover:shadow-raised ${f.wide ? "md:col-span-2" : ""}`} style={{ transitionDelay: `${(i % 3) * 70}ms` }}>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-accent/10"><f.icon className="h-5 w-5" /></span>
      <h3 className="mt-6 text-lg font-semibold tracking-tight">{f.title}</h3>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{f.body}</p>
    </div>
  );
}

function SectionHead({ eyebrow, title, body, center, night }: { eyebrow: string; title: string; body?: string; center?: boolean; night?: boolean }) {
  return (
    <div className={`reveal max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <Eyebrow className={night ? "text-accent-bright" : ""}>{eyebrow}</Eyebrow>
      <h2 className={`mt-4 text-3xl font-semibold tracking-[-0.025em] sm:text-[2.6rem] sm:leading-[1.1] ${night ? "text-white" : ""}`}>{title}</h2>
      {body && <p className={`mt-4 text-[17px] leading-relaxed ${night ? "text-white/60" : "text-muted"}`}>{body}</p>}
    </div>
  );
}

export default async function Landing({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const forWho = (await searchParams).for;
  const preorder = env.stripePreorderLink;
  return (
    <div className="overflow-x-clip">
      <SiteNav />
      <main id="main">
        {/* Hero */}
        <section className="relative">
          <div className="bg-grid mask-radial pointer-events-none absolute inset-0 -top-16" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-5 pb-20 pt-16 sm:px-8 sm:pt-24">
            <div className="mx-auto max-w-5xl text-center">
              <a href="#how" className="inline-flex animate-rise items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pl-1 pr-3 text-[13px] text-ink-2 shadow-card backdrop-blur transition-colors hover:border-line-strong">
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-ink">New</span>
                Checks your Form 1099-DA against your own records
                <ArrowRight className="h-3.5 w-3.5 text-faint" />
              </a>
              <h1 className="mt-7 animate-rise text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.035em] [animation-delay:60ms] sm:text-6xl lg:text-[4.25rem]">
                Your crypto taxes, reconciled by an agent.
                <span className="block text-muted">You answer the questions only you can.</span>
              </h1>
              <p className="mx-auto mt-7 max-w-2xl animate-rise text-lg leading-relaxed text-muted [animation-delay:120ms]">
                Connect your wallets and exchange exports. {APP_NAME} traces every swap, bridge and transfer, works out your cost basis wallet by wallet, and shows you why it decided each one. You only answer what the records can&apos;t show.
              </p>
              <div className="mt-9 flex animate-rise flex-col items-center justify-center gap-3 [animation-delay:180ms] sm:flex-row">
                <DemoButton className="w-full sm:w-auto" />
                <a href="#waitlist" className={buttonStyles({ size: "lg", variant: "secondary", className: "w-full sm:w-auto" })}>Join the waitlist</a>
              </div>
              <p className="mt-5 animate-rise text-sm text-muted [animation-delay:220ms]">
                <Lock className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" />Read-only. We never ask for keys or hold your crypto.
              </p>
            </div>
            <div className="relative mx-auto mt-16 max-w-6xl animate-rise [animation-delay:300ms]">
              <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[40px] bg-gradient-to-b from-accent/10 via-accent/[0.03] to-transparent blur-2xl" aria-hidden="true" />
              <ProductMock />
              <p className="mt-4 text-center text-xs text-faint">The demo workspace, after answering Not sure to all {DEMO_FACTS.questions} questions. Try it and you&apos;ll see the same numbers.</p>
            </div>
          </div>
        </section>

        {/* Sources strip */}
        <section className="border-y border-line bg-surface" aria-label="Supported sources">
          <div className="mx-auto grid max-w-7xl gap-5 px-5 py-8 sm:px-8 lg:grid-cols-[150px_1fr] lg:items-center lg:gap-x-10">
            <p className="text-center text-sm text-muted lg:text-left">Wallets on</p>
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 lg:justify-start">
              {CHAINS.map((s) => <li key={s} className="text-[15px] font-semibold tracking-tight text-ink-2/80">{s}</li>)}
            </ul>
            <p className="text-center text-sm text-muted lg:text-left">Raw exports from</p>
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 lg:justify-start">
              {VERIFIED_EXCHANGE_NAMES.map((s) => <li key={s} className="text-[15px] font-semibold tracking-tight text-ink-2/80">{s}</li>)}
              {BETA_EXCHANGE_NAMES.map((s) => <li key={s} className="text-[15px] font-semibold tracking-tight text-ink-2/50">{s} <span className="ml-0.5 rounded bg-subtle px-1.5 py-px align-middle text-[10px] font-medium uppercase tracking-wider text-faint ring-1 ring-line">Beta</span></li>)}
            </ul>
          </div>
        </section>

        {/* Problem */}
        <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="problem">
          <SectionHead eyebrow="The problem" title="Crypto tax tools hand you a spreadsheet and a guess." body="Importing is the easy part. The hours go into matching transfers, chasing missing cost basis and second-guessing classifications nobody explained." />
          <h2 id="problem" className="sr-only">The problem</h2>
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
            {PROBLEM_STATS.map((s, i) => (
              <div key={s.stat} className="reveal bg-surface p-8" style={{ transitionDelay: `${i * 70}ms` }}>
                <p className="num text-5xl font-semibold tracking-[-0.04em]">{s.stat}<sup className="ml-1 align-super text-sm font-normal text-faint">{i + 1}</sup></p>
                <p className="mt-4 text-[15px] leading-relaxed text-muted">{s.text}</p>
              </div>
            ))}
          </div>
          <ol className="mt-5 space-y-1 text-xs text-faint">
            {PROBLEM_STATS.map((s, i) => (
              <li key={s.url}>{i + 1}. <a href={s.url} className="underline decoration-line-strong underline-offset-2 hover:text-ink" rel="noopener noreferrer" target="_blank">{s.source}</a></li>
            ))}
          </ol>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-t border-line bg-surface">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
            <SectionHead eyebrow="How it works" title="From wallet addresses to signed-off reports in three steps." />
            <ol className="mt-16 grid gap-6 lg:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.n} className="reveal flex flex-col overflow-hidden rounded-2xl border border-line bg-bg" style={{ transitionDelay: `${i * 90}ms` }}>
                  <div className="p-7">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-faint">{s.n}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface ring-1 ring-line"><s.icon className="h-4 w-4 text-accent" /></span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
                  </div>
                  <div className="mt-auto border-t border-line bg-subtle/60 p-5">{s.visual}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 1099-DA check */}
        <section id="1099-da" className="scroll-mt-20 mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.25fr] lg:items-center">
            <div>
              <SectionHead eyebrow="Form 1099-DA check" title="Your exchange's 1099-DA, checked line by line." body="Brokers now report your crypto sales to the IRS. Many lines show the sale price with no cost basis, so on paper the whole sale looks like profit. Add the form and we match every line to your on-chain history." />
              <ul className="reveal mt-8 space-y-3 text-[15px] text-ink-2">
                {["Finds each 1099-DA sale in your records by asset, date and amount", "Fills in the basis the broker didn't have, from your wallet history", "Puts every sale in the right Form 8949 box (H or K when basis is missing)", "Flags proceeds or basis that don't match, and sales the form left out"].map((x) => (
                  <li key={x} className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{x}</li>
                ))}
              </ul>
            </div>
            <div className="reveal overflow-hidden rounded-2xl border border-line bg-surface shadow-raised">
              <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-sm">
                <FileCheck2 className="h-4 w-4 text-muted" /><span className="font-medium">Coinbase Form 1099-DA check</span><span className="ml-auto text-xs text-faint">Demo data</span>
              </div>
              <div className="grid gap-px bg-line sm:grid-cols-2">
                <div className="bg-subtle/60 p-5">
                  <p className="text-xs font-medium uppercase tracking-wider text-faint">What the broker reported</p>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between"><dt className="text-muted">Sold</dt><dd className="font-medium">1.5 ETH on Jun 12, 2025</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Proceeds</dt><dd className="num font-medium">{money(B.proceeds)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Cost basis</dt><dd className="font-medium text-warn">Not reported</dd></div>
                    <div className="flex justify-between border-t border-line pt-2.5"><dt className="text-muted">Gain the IRS sees</dt><dd className="num font-semibold">{money(B.proceeds)}</dd></div>
                  </dl>
                </div>
                <div className="bg-surface p-5">
                  <p className="text-xs font-medium uppercase tracking-wider text-accent">Matched to your records</p>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between"><dt className="text-muted">Basis from</dt><dd className="font-medium">Your wallet history</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Proceeds</dt><dd className="num font-medium">{money(B.proceeds)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Cost basis</dt><dd className="num font-medium">{money((Number(B.proceeds) - Number(B.realGain)).toFixed(2))}</dd></div>
                    <div className="flex justify-between border-t border-line pt-2.5"><dt className="text-muted">Your real gain</dt><dd className="num font-semibold text-accent">{money(B.realGain)}</dd></div>
                  </dl>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-accent-soft/60 px-5 py-4 text-sm">
                <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-xs font-medium ring-1 ring-line">Form 8949 box {B.box}</span>
                <span className="text-ink-2">Without your basis, this one line overstates your gain by <span className="num font-semibold">{money(B.overstatement)}</span>.</span>
              </div>
              <p className="border-t border-line px-5 py-3 text-xs leading-relaxed text-muted">Demo data with every question answered Not sure. 0.5 ETH of this sale has no known purchase, so it counts at $0 cost. Tell us when you bought it and the real gain drops further.</p>
            </div>
          </div>
        </section>

        {/* Product / features */}
        <section id="product" className="scroll-mt-20 mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <SectionHead eyebrow="Why it's different" title="An agent that shows its work." body="Every number traces back to a transaction, a rule and a reason you can read. Change any decision and everything recalculates." />
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {FEATURES.slice(0, 4).map((f, i) => <FeatureCard key={f.title} f={f} i={i} />)}
            <div className="reveal rounded-2xl border border-night bg-night p-7 text-white" style={{ transitionDelay: "140ms" }}>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-accent-bright">Exports</p>
              <ul className="mt-5 space-y-3 text-[15px]">
                {["Form 8949 data (CSV)", "Income summary (CSV)", "Audit trail (CSV)", "1099-DA check (CSV)", "Summary (JSON)"].map((x) => <li key={x} className="flex items-center gap-2.5 text-white/85"><Check className="h-4 w-4 text-accent-bright" />{x}</li>)}
              </ul>
              <p className="mt-6 text-sm leading-relaxed text-white/55">Preview every file as a draft. Approve to lock the final version, or re-run anytime if you find a forgotten wallet.</p>
            </div>
            <div className="reveal grid gap-6 rounded-2xl border border-line bg-surface p-7 shadow-card md:col-span-3 md:grid-cols-[1fr_1.4fr] md:items-center">
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-accent/10"><ScrollText className="h-5 w-5" /></span>
                <h3 className="mt-6 text-lg font-semibold tracking-tight">{FEATURES[4]!.title}</h3>
                <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">{FEATURES[4]!.body}</p>
              </div>
              <div className="overflow-hidden rounded-xl border border-line font-mono text-xs">
                {DEMO_FACTS.audit.map((x) => [x.date, x.by, x.ref, x.what]).map(([t, a, r, m]) => (
                  <div key={t} className="grid grid-cols-[88px_56px_64px_1fr] gap-3 border-b border-line px-4 py-2.5 last:border-0">
                    <span className="text-faint">{t}</span><span className="text-accent">{a}</span><span className="text-muted">{r}</span><span className="truncate text-ink-2">{m}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="relative scroll-mt-20 overflow-hidden bg-night">
          <div className="bg-grid-night mask-radial pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
            <div className="grid gap-14 lg:grid-cols-[1fr_1.3fr] lg:items-center">
              <div>
                <SectionHead night eyebrow="Security and trust" title="Your data stays yours. Your keys stay home." body="We built the product read-only from day one. No keys, no custody, no way for us to move your funds." />
                <div className="reveal mt-8 flex items-center gap-3 text-sm text-white/60">
                  <ShieldCheck className="h-5 w-5 text-accent-bright" /> Software output, not tax advice. You stay in control of what gets filed.
                </div>
              </div>
              <div className="grid gap-px overflow-hidden rounded-2xl border border-night-line bg-night-line sm:grid-cols-2">
                {SECURITY.map((s, i) => (
                  <div key={s.title} className="reveal bg-night-2 p-7" style={{ transitionDelay: `${i * 70}ms` }}>
                    <s.icon className="h-5 w-5 text-accent-bright" />
                    <h3 className="mt-5 font-semibold text-white">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/55">{s.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* For accountants */}
        <section id="accountants" className="scroll-mt-20 border-b border-line bg-surface">
          <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <SectionHead eyebrow="For accountants" title="Stop chasing clients for wallet history." body="Your client knows what that transfer was. You know how to file it. Basis connects the two without a single email thread." />
              <ol className="mt-10 space-y-6">
                {[
                  { icon: Briefcase, t: "Set up the client's workspace", b: "Add their public addresses and exchange exports. The agent reconciles everything it can on its own." },
                  { icon: Send, t: "Send one private link", b: "Your client sees only the open questions, never your notes, totals or reports. Turn the link off anytime." },
                  { icon: Smartphone, t: "They answer on their phone", b: "Multiple choice, a few seconds each, with a Not sure option. Their answers land in the audit trail." },
                  { icon: FileSpreadsheet, t: "You get files you can sign off on", b: "Form 8949 data, the 1099-DA check and an audit trail that shows who decided what, and why." },
                ].map((s, i) => (
                  <li key={s.t} className="reveal flex gap-4" style={{ transitionDelay: `${i * 70}ms` }}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-accent/10"><s.icon className="h-5 w-5" /></span>
                    <div><h3 className="font-semibold tracking-tight">{s.t}</h3><p className="mt-1 text-[15px] leading-relaxed text-muted">{s.b}</p></div>
                  </li>
                ))}
              </ol>
              <a href="?for=accountant#waitlist" className={buttonStyles({ size: "lg", className: "reveal mt-10" })}>Join the accountant waitlist <ArrowRight className="h-4 w-4" /></a>
            </div>
            <div className="reveal relative mx-auto w-full max-w-[340px]">
              <div className="absolute -inset-8 -z-10 rounded-[48px] bg-gradient-to-b from-accent/10 to-transparent blur-2xl" aria-hidden="true" />
              <div className="rounded-[2.2rem] border border-line-strong bg-night p-2.5 shadow-float">
                <div className="overflow-hidden rounded-[1.75rem] bg-bg">
                  <div className="flex items-center justify-between border-b border-line bg-surface px-5 py-3 text-[11px] text-muted"><span className="font-semibold text-ink">Basis</span><span className="flex items-center gap-1"><Lock className="h-3 w-3" />Private link</span></div>
                  <div className="space-y-4 p-5">
                    <p className="text-[17px] font-semibold leading-snug tracking-tight">Hi Alex, your accountant has 3 questions</p>
                    <div className="h-1 overflow-hidden rounded-full bg-ink/[0.06]"><div className="h-full w-1/3 rounded-full bg-accent" /></div>
                    <div className="rounded-xl border border-line bg-surface p-4 shadow-card">
                      <p className="text-sm font-medium leading-snug">You sent 2 ETH to 0x7f3a…9c21 on Mar 14. What was it?</p>
                      <div className="mt-3 space-y-1.5 text-[13px]">
                        {["My own wallet", "Payment for something", "A gift", "Not sure"].map((o, i) => (
                          <div key={o} className={`rounded-lg border px-3 py-2 ${i === 0 ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-ink-2"}`}>{o}</div>
                        ))}
                      </div>
                      <div className="mt-3 rounded-lg bg-ink py-2 text-center text-[13px] font-medium text-white">Save answer</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <SectionHead center eyebrow="Pricing" title="See your numbers first. Pay when they're right." body={`${PRICING.label}. You only pay to download your final, approved reports.`} />
          <div className="reveal mx-auto mt-14 grid max-w-5xl gap-6 rounded-2xl border border-accent/25 bg-accent-soft/50 p-7 sm:p-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium text-accent-ink"><span className="num rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold ring-1 ring-accent/20">$0</span>Free preview</p>
              <h3 className="mt-3 text-xl font-semibold tracking-tight">{PRICING.free.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{PRICING.free.body}</p>
            </div>
            <ul className="grid gap-2.5 text-[15px] text-ink-2 sm:grid-cols-2">
              {PRICING.free.included.map((f) => <li key={f} className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{f}</li>)}
            </ul>
          </div>
          <div className="mx-auto mt-4 grid max-w-5xl gap-4 lg:grid-cols-3">
            {PRICING.tiers.map((t, i) => {
              const featured = t.id === "defi";
              return (
                <div key={t.id} className={`reveal relative flex flex-col rounded-2xl p-8 ${featured ? "bg-night text-white shadow-float ring-1 ring-night" : "border border-line bg-surface shadow-card"}`} style={{ transitionDelay: `${i * 70}ms` }}>
                  {featured && <span className="absolute right-6 top-6 rounded-full bg-accent-bright/15 px-2.5 py-0.5 text-xs font-medium text-accent-bright ring-1 ring-accent-bright/25">Best for DeFi</span>}
                  <h3 className={`font-semibold ${featured ? "text-white" : ""}`}>{t.name}</h3>
                  <p className={`mt-1 text-sm ${featured ? "text-white/55" : "text-muted"}`}>{TIER_NOTES[t.id]}</p>
                  <p className="num mt-5 flex items-baseline gap-1">
                    <span className="text-5xl font-semibold tracking-[-0.04em]">${t.price}</span>
                    <span className={featured ? "text-white/50" : "text-muted"}>/{t.period}</span>
                  </p>
                  <ul className={`mt-7 flex-1 space-y-3 text-[15px] ${featured ? "text-white/80" : "text-ink-2"}`}>
                    {t.features.map((f) => <li key={f} className="flex items-start gap-2.5"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${featured ? "text-accent-bright" : "text-accent"}`} />{f}</li>)}
                  </ul>
                  {preorder ? (
                    <a href={preorder} className={buttonStyles({ size: "lg", variant: featured ? "light" : "primary", className: "mt-8" })} rel="noopener noreferrer">Pre-order</a>
                  ) : (
                    <a href="#waitlist" className={buttonStyles({ size: "lg", variant: featured ? "light" : "secondary", className: "mt-8" })}>Join waitlist</a>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-8 text-center text-sm text-muted">{PRICING.pastYearsNote}</p>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-t border-line bg-surface">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-[1fr_1.6fr]">
            <SectionHead eyebrow="FAQ" title="Questions, answered." body="Can't find what you need? Join the waitlist and reply to the first email." />
            <div className="reveal divide-y divide-line border-y border-line">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex list-none items-center justify-between gap-6 text-[17px] font-medium">
                    {q}
                    <span className="relative h-4 w-4 shrink-0 text-faint transition-transform duration-200 group-open:rotate-45" aria-hidden="true">
                      <span className="absolute left-1/2 top-0 h-4 w-px -translate-x-1/2 bg-current" /><span className="absolute left-0 top-1/2 h-px w-4 -translate-y-1/2 bg-current" />
                    </span>
                  </summary>
                  <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA + waitlist */}
        <section id="waitlist" className="scroll-mt-20 px-5 py-24 sm:px-8">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-night px-6 py-20 text-center sm:px-16">
            <div className="bg-grid-night mask-radial pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[640px] -translate-x-1/2 rounded-full bg-accent-bright/15 blur-3xl" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.08]">Finish your crypto taxes without the spreadsheet.</h2>
              <p className="mt-5 text-[17px] text-white/60">We&apos;ll email you once when it&apos;s ready for your tax year. Nothing else.</p>
              <div className="mt-9"><WaitlistForm night defaultSegment={forWho === "accountant" ? "Accountant" : undefined} /></div>
              <div className="mt-6 text-sm text-white/45">Or <DemoButton variant="link" label="try the demo" className="cursor-pointer text-white underline decoration-white/30 underline-offset-4 hover:decoration-white" /> with sample data right now.</div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <RevealOnScroll />
    </div>
  );
}
