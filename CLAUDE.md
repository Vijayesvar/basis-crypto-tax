# CLAUDE.md

## Rules
1. All money and token amounts use decimal.js (`Decimal`). Never use JS `number` for amounts, prices, basis or gains. Store amounts in Postgres as `numeric` (text in TS via Drizzle `numeric` mode string).
2. The LLM never computes amounts, prices, dates or gains. It only returns a category, confidence, rationale and optional question. All math lives in `src/lib/tax/`.
3. Every classification stores: `source` (rule | llm | user), `ruleId` or model name, `confidence`, `rationale`. Nothing is classified without a stored reason.
4. Never accept or store private keys or seed phrases. Input validation rejects them (see `src/lib/security/secretDetector.ts`) and never logs the rejected value.
5. The product is read-only: public addresses and CSV uploads only. No signing, no custody, no exchange API keys in the MVP.
6. No buy/sell recommendations anywhere in UI copy or AI output.
7. Every external provider sits behind an adapter interface in `src/lib/providers/`. Demo Mode (MOCK_PROVIDERS=true) swaps every adapter for a fixture-backed one.
8. The pipeline is resumable and chunked: no request handler may run longer than ~20 seconds. Long work advances in steps (see `src/lib/pipeline/`).
9. Tests first for the tax engine: `src/lib/tax/` must keep 100% of the scenarios in BUILD_SPEC.md Section 18 passing.
10. Run `pnpm typecheck && pnpm lint && pnpm test` before declaring any milestone done.
11. No em dashes in user-facing copy. Keep copy plain and human.
