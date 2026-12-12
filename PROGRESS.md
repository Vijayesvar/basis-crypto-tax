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
- `/privacy` and `/terms` are drafts, each topped with "Draft. Have a lawyer review before launch."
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
10. **Problem-stat sources on the landing page link to each publisher's site**, not the exact article. Swap in the article URLs (see `src/config/marketing.ts`).
11. **The rate limiter is in memory.** It works on one instance. On Vercel, each instance has its own counter. Move it to Upstash or Postgres if abuse shows up.
12. **Missing-price questions** have both "It's worthless" (a real answer) and "Not sure" (the cautious default). The spec's rule that every question has a Not sure option still holds.
13. **E2E browser.** The bundled headless Chromium would not start in this Windows environment (`spawn UNKNOWN`). The config takes `PW_CHANNEL=msedge` (or `chrome`) to use an installed browser.
14. **Dates** in questions, transactions and reports use the workspace time zone setting, which defaults to UTC, not the viewer's local time.

## Known gaps / next steps

- Live provider runs have not been exercised against real APIs: no keys were available. Run one real wallet with keys before launch.
- Only the Coinbase CSV and the generic template are supported. Other exchanges need a parser each.
- The selector table and registry could grow, and the registry needs periodic re-verification.
