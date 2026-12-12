# Basis

A crypto tax agent. It reads public wallet addresses and exchange CSVs, reconciles transfers, swaps and bridges, and works out cost basis wallet by wallet. It asks you only what it can't know, then produces Form 8949 data, an income summary and an audit trail. It is read-only and never takes keys.

See `PROGRESS.md` for what's built and every deviation from the spec. `CLAUDE.md` has the rules the code follows.

## Run it locally (no setup)

```powershell
pnpm install
```

```powershell
pnpm dev
```

Open http://localhost:3000 and click **Try the demo**.

With `.env.local` as shipped (`MOCK_PROVIDERS=true`, empty `DATABASE_URL`), the app uses fixture data and an embedded Postgres stored in `.data/`. No accounts or keys are needed.

## Checks

```powershell
pnpm typecheck; pnpm lint; pnpm test
```

End-to-end test. It starts its own server on port 3100, so stop `pnpm dev` first:

```powershell
$env:PW_CHANNEL = "msedge"; pnpm e2e
```

## Live data

Set `MOCK_PROVIDERS=false` and fill in `.env.local` (all variables are in `.env.example`):

| Variable | What it's for |
| --- | --- |
| `ANTHROPIC_API_KEY` | Classifying transactions the rules can't decide |
| `ETHERSCAN_API_KEY` | Ethereum, Arbitrum and Polygon history (free plan) |
| `ALCHEMY_API_KEY` | Base and Optimism history. Etherscan's free plan doesn't cover them |
| `HELIUS_API_KEY` | Solana history |

Prices come from DeFiLlama, and Bitcoin history from mempool.space's Esplora API. Neither needs a key. Set `BITCOIN_API_URL` to use another Esplora server (for example your own). `/app` shows which keys are missing.

## Deploy (Vercel + Neon)

1. Create a Neon Postgres database and copy its connection string.
2. Run the migrations (again after every release that adds one in `drizzle/`):

   ```powershell
   $env:DATABASE_URL = "<neon url>"; pnpm db:migrate
   ```

3. Import the repo into Vercel. Set `DATABASE_URL`, `APP_URL`, `MOCK_PROVIDERS=false` and the API keys above. Optionally set `STRIPE_PREORDER_LINK`.
4. Deploy, then check `/api/health`, which reports the database status.

Before launch:

- Have a lawyer review `/privacy` and `/terms`.
- Replace the landing page source links in `src/config/marketing.ts` with the exact article URLs.
- Re-verify the contract registry in `src/lib/classify/registry.ts`.
