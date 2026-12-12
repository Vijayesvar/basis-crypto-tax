# PROGRESS

Build log for Basis, following the milestones in `Build_spec.pdf`. Each milestone was closed with `pnpm typecheck && pnpm lint && pnpm test`.

Current state: **M1 to M11 done. M12 (deploy) is documented but not run**, because it needs your Vercel, Neon and Anthropic accounts.

Final checks:

- `pnpm typecheck`: clean.
- `pnpm lint`: clean.
- `pnpm test`: 69 tests in 7 files, all passing. That includes all 18 Section 18.1 tax scenarios.
- `PW_CHANNEL=msedge pnpm e2e`: 3 of 3 passing. This is the full demo flow in a real browser.

## Milestones

### M1 Scaffold

- Next.js 16.5 (App Router), React 19, TypeScript strict with `noUncheckedIndexedAccess`.
- Tailwind v4 and hand-written shadcn-style components in `src/components/ui`.
- Drizzle, decimal.js, zod 4, Vitest and Playwright.
- `CLAUDE.md` holds the rules from the spec word for word.
- `.env.example` lists every variable.
- Next 16 renamed `middleware.ts` to `proxy.ts`. The private-link cookie handler lives in `src/proxy.ts`.

### M2 Landing page

- `src/app/(marketing)/page.tsx` has all of the Section 14 copy:
  - Hero, the problem cards with numbered source links, how it works with inline SVG icons, and why it's different.
  - Trust strip, pricing from `src/config/app.ts`, FAQ and the waitlist form with segments.
- The Pre-order button only appears when `STRIPE_PREORDER_LINK` is set. Otherwise each tier shows "Join waitlist".
- `/privacy` and `/terms` are drafts. A lawyer still needs to review them; the reminder is a code comment in `LegalPage.tsx`, not shown to visitors.
- The E2E test checks that the page has none of these words: revolutionary, seamless, unlock, supercharge, guaranteed, IRS-compliant, and no em dashes.

### M3 Data model and workspaces

- `src/db/schema.ts` covers every Section 6 table. The migration is `drizzle/0000_init.sql`.
- Workspace tokens are 32 random bytes. Only their sha256 is stored, and they are compared in constant time.
- The token cookie is httpOnly, secure in production and sameSite=lax.
- Deleting a workspace cascades to every row.

### M4 Tax engine (tests first)

- The engine is in `src/lib/tax/engine.ts` and the report builders are in `reports.ts`.
- Lot methods: FIFO and HIFO. Basis is tracked per wallet.
- Holding period: the anniversary is compared by calendar date, and Feb 29 maps to Feb 28.
- Gas spent counts as a disposal.
- Basis and dates carry through own transfers, wraps and deposits.
- When basis is missing, an unknown-basis lot at $0 is created and the event is flagged.
- `tests/tax/engine.test.ts` has all 18 scenarios from Section 18.1 plus 2 extras.

### M5 Providers

- Every adapter has an interface in `src/lib/providers/types.ts`.
- Real adapters:
  - Etherscan V2
  - Alchemy (asset transfers)
  - Helius (enhanced transactions)
  - DeFiLlama (historical prices)
  - 4byte (selector lookup)
  - Anthropic
- Demo Mode (`MOCK_PROVIDERS=true`) swaps every adapter for a fixture-backed one.
- Unit tests run the real adapters against recorded responses (`tests/normalize/providers.test.ts`), so no live calls happen in tests.

### M6 Normalization and CSV

- EVM: normal, token and internal rows are grouped into one transaction per hash. Legs and the fee are computed, and the WETH leg of `deposit()` is synthesized.
- Solana: transactions come from Helius enhanced data.
- CSV: Coinbase parsing finds the header row and parses Convert notes. A generic template is also supported. An unknown header gives an error that lists the columns found.

### M7 Classification

- Rules R1 to R12 are in `src/lib/classify/rules.ts`, each with a test.
- Exchange-to-wallet matching uses amount and time, or the tx hash.
- Bridges are matched across chains.
- The LLM classifier:
  - Uses tool calling with a strict schema.
  - Retries once, then falls back to a question.
  - Has a pattern cache, so 2 identical swaps make 1 call.
  - Escalates to the smart model when confidence is low.
- The LLM never sees or returns amounts used for math. Rationale templates are re-filled locally.

### M8 Pipeline

- `src/lib/pipeline/`: the stages are fetching, normalizing, pricing, classifying, awaiting answers, computing, and ready for review.
- `/advance` does at most about 15 seconds of work per call, and the client calls it every 1.5 seconds while a run is active.
- Each stage can resume after an error.

### M9 App UI

The workspace screens are:

- `/app` (start or demo).
- `/w/[id]` with a progress bar, counters, Retry, the wallet form (auto-detect and chain checkboxes) and CSV upload with a template download.
- Questions.
- Review, with totals, the 5 biggest decisions, warnings, downloads and approval with the acknowledgement checkbox.
- Transactions, with search, filter, a drawer showing the reason, the tax effect and the legs, and a way to change the category.
- Settings, with plain explanations and delete.

### M10 Reports

- Form 8949 CSV (boxes I/L, see below), income CSV, audit trail CSV and summary JSON.
- Everything is watermarked DRAFT until approval.
- Every report carries the disclaimer.

### M11 Security and E2E

- Secrets are rejected and never logged: hex private keys, BIP-39 phrases, and keys pasted into answers, labels or CSV cells. Checked against the live server.
- Rate limits:
  - Waitlist: 5 per minute per IP. The 6th request got a 429 when tested.
  - Workspace creation: 10 per minute.
  - Uploads: 20 per minute.
- API calls without the private link return 401.
- Logs hash wallet addresses.
- `tests/e2e/demo.spec.ts` runs the demo: answer every question, review, check the DRAFT download, approve, check the final download.

### M12 Deploy (not run)

Steps are in README.md.

## Product update (December 2026)

Built from a product review: more exchanges, Bitcoin, the Form 1099-DA check, an accountant workflow and a free preview.

### Exchange CSVs

- Raw exports from Coinbase, Kraken, Gemini, Robinhood, Crypto.com App, Binance.US, Cash App, Bitstamp and Uphold, plus the generic template. Code: `src/lib/ingest/csv/`.
- The upload form detects the exchange from the header row. A dropdown overrides it and shows where to find each export.
- Rows that don't change your crypto (fiat deposits, stock trades in Robinhood, internal moves) are skipped and counted, and the upload message says what was skipped.
- **Not verified against real exports.** Each layout was written from the exchange's documented columns and tested with hand-made sample files (`tests/normalize/exchanges.test.ts`). Exchanges change their exports. Test each one with a real file before launch.

### Bitcoin

- Read-only Bitcoin addresses (legacy, P2SH, SegWit and Taproot), with checksum checks. History comes from Esplora (mempool.space by default, `BITCOIN_API_URL`).
- Each address is a source. Transfers between your own addresses, and from exchanges, are matched like any other chain.
- WIF private keys and extended private keys (xprv and friends) are rejected like seed phrases.
- Not done: xpub/zpub wallets. They need address derivation; until then users add addresses one by one. Change addresses that aren't added look like sends to someone else.

### Form 1099-DA check

- Upload a broker's 1099-DA as CSV (template at `/1099da-template.csv`). Each line is matched to a sale in your records by asset, date (within a day) and units (within 0.5%).
- Each line gets a status: matches, basis not reported, basis differs, proceeds differ, or not in your records. Sales the form left out are listed.
- The result picks the Form 8949 box: G/J when basis was reported, H/K when not, I/L for sales on no 1099. Before this, every sale went to I/L.
- The Review page shows the gain the form implies next to the real gain, and there's a `form1099da_check_<year>.csv` download.
- Math is in `src/lib/tax/reconcile1099da.ts` (Decimal only). Tests in `tests/tax/reconcile.test.ts` and the demo test.

### Accountant client link

- Settings has a client link: a second private link that shows only the open questions. The client answers on their phone.
- Only the hash is stored, the full link is shown once, and turning it off cuts access at once. The client link can't open the workspace, and the owner link isn't a client link.
- Answers given through the link are marked `via: client_link` in the audit trail.
- The landing page has a For accountants section, and its button pre-selects "Accountant" on the waitlist.

### Free preview and copy

- Pricing now says connecting, running and reviewing are free, and you pay for the final approved files. The tiers and prices are unchanged.
- There is no payment step in the app yet, so final downloads are free during early access, and the Review page says so. Add the paywall when Stripe is wired in.
- The hero badge uses the tax year people are working on: last year through October, the current year from November (`activeTaxYear`). New workspaces default to it.
- The Draft vs Approved copy now explains why it helps. A new 1099-DA section on the landing page shows the demo's real numbers ($3,880.50 reported with no basis, $1,470.50 real gain).

### Database

- Migration `drizzle/0001_features_v2.sql`: new source kinds, `sources.format`, `workspaces.client_secret_hash/client_name` and a `broker_forms` table.

## Review fixes (December 2026)

From a hands-on product review of the demo:

- **Impossible answers are refused.** A missing-basis answer with a purchase date after the sale, a future date, or a zero or negative amount is rejected with a specific message (`src/lib/tax/manualBasis.ts`), in the browser and on the server. The question stays open. A same-day purchase is placed just before the sale.
- **Transactions count USD once.** Swaps and own transfers show the outgoing side only (`txValueUsd`).
- **CSV files start with the header row.** Notes, the disclaimer and the DRAFT mark go after the data, and every row has a Status column (DRAFT or Approved).
- **"Not sure" is never shown as your decision.** It's labeled "Default after 'Not sure'" with a "(default)" category tag in the app, review and audit trail.
- **Cleaner Form 8949.** Lines that are $0.00 on both sides are dropped, lines are sorted by box (G to L) then date, and a new setting (on by default) combines network-fee lines per wallet, asset and day. Totals don't change.
- **Smaller fixes.** A rejected seed phrase is cleared from the field. The amount field has a proper label. New rule R14 matches deposits to known staking and lending contracts (the Lido stake was an AI guess before).
- **Landing page.** Claims are ones the demo can back up. Mock-ups come from `src/config/demoFacts.ts`, and `tests/pipeline/demoFacts.test.ts` fails if they drift from a real demo run. Source links point at the actual pages. Coinbase is listed as supported, and the other eight exchanges are marked Beta until a real export from each has been run through the app (`VERIFIED_FORMATS` in `src/config/exchanges.ts`).
- **Faster start.** "Try the demo" posts to `/api/demo` and lands straight in the workspace. Hero content is visible from the first paint, and scroll reveals no longer wait for React to load.

## Deviations and why

1. **Embedded Postgres when `DATABASE_URL` is empty.**
   - The app uses PGlite (real Postgres compiled to WASM), stored in `.data/`, so the app and demo run with zero setup.
   - Production uses `DATABASE_URL` (Neon) through postgres-js. Same schema and migrations.
2. **Lease column instead of `pg_advisory_lock`.**
   - Advisory locks are tied to a session, which doesn't hold up with pooled serverless connections.
   - `workspaces.lease_until` does the same job.
3. **Extra columns beyond Section 6.**
   - Added: `workspaces.is_demo/report_version/report/last_error/lease_until`, `transactions.fee_symbol/fee_value_usd/meta`, `movements.seq`, `classifications.provisional`, `questions.details`, `tax_events.source_id/symbol/is_fee`, and a `contract_info_cache` table.
   - Each one holds data the spec's features need, such as versioned reports, the fee value and the question context.
4. **Rule R13 (added).** An exchange deposit that matches no wallet becomes an "inbound unknown" question instead of being guessed.
5. **Selector table has 57 entries, not about 300.** All 57 are ones I'm confident of. Anything else falls back to the 4byte API and is cached.
6. **Form 8949 boxes I and L.** The 2025 IRS instructions (irs.gov/instructions/i8949) say digital assets not reported on a 1099-DA or 1099-B use box I (short-term) or L (long-term), not C or F. The table is in `src/config/form8949.ts` with the citation.
7. **Etherscan free plan does not cover Base or OP Mainnet.**
   - Per the Etherscan V2 docs, those are paid-only.
   - Those chains default to Alchemy when `ALCHEMY_API_KEY` is set. Override with `EVM_PROVIDER_<CHAIN>`.
   - Alchemy transfer rows carry no gas fee, so fees on those chains are $0 unless Etherscan is used.
8. **Unverified endpoints.**
   - The Helius base URL is configurable (`HELIUS_BASE_URL`); the default host was not confirmed.
   - The DeFiLlama docs returned 403 at build time, so its URL format follows the long-standing `/prices/historical/{ts}/{coins}` shape and is covered by a recorded-response test.
   - Check both before going live.
9. **Registry addresses.** Every contract in `src/lib/classify/registry.ts` carries a `verifiedFrom` URL. No exchange hot-wallet addresses are included, because no source was confirmed. Re-verify before launch.
10. **Problem-stat sources** now link to the exact pages (checked December 2026, see `src/config/marketing.ts`).
11. **The rate limiter is in memory.** It works on one instance. On Vercel, each instance has its own counter. Move it to Upstash or Postgres if abuse shows up.
12. **Missing-price questions** have both "It's worthless" (a real answer) and "Not sure" (the cautious default). The spec's rule that every question has a Not sure option still holds.
13. **E2E browser.** The bundled headless Chromium would not start in this Windows environment (`spawn UNKNOWN`). The config takes `PW_CHANNEL=msedge` (or `chrome`) to use an installed browser.
14. **Dates** in questions, transactions and reports use the workspace time zone setting, which defaults to UTC, not the viewer's local time.

## Known gaps / next steps

- Live provider runs have not been exercised against real APIs: no keys were available. Run one real wallet with keys before launch.
- Exchange CSV parsers need checking against real exports (see Product update).
- No xpub support for Bitcoin yet.
- No payment step: final downloads are free until Stripe is added.
- The selector table and registry could grow, and the registry needs periodic re-verification.
