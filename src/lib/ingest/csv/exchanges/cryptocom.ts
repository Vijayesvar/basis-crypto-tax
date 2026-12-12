/**
 * Crypto.com App export (Accounts > Crypto Wallet > Export). Columns:
 *   Timestamp (UTC), Transaction Description, Currency, Amount, To Currency, To Amount,
 *   Native Currency, Native Amount, Native Amount (in USD), Transaction Kind
 */
import { D } from "@/lib/util/decimal";
import type { GenericRow } from "../types";
import { abs, bump, conversion, FIAT, mustDate, num, pick, readTable, row, type ParseResult } from "../table";

const INCOME = new Set([
  "referral_card_cashback", "crypto_earn_interest_paid", "mco_stake_reward", "rewards_platform_deposit_credited", "referral_bonus",
  "referral_gift", "admin_wallet_credited", "supercharger_reward_to_app_credited", "staking_reward", "crypto_earn_extra_interest_paid",
]);
const STAKING = new Set(["crypto_earn_interest_paid", "mco_stake_reward", "staking_reward", "crypto_earn_extra_interest_paid", "supercharger_reward_to_app_credited"]);
/** Moves between the user's own Crypto.com balances. They don't change ownership. */
const INTERNAL = new Set([
  "crypto_earn_program_created", "crypto_earn_program_withdrawn", "lockup_lock", "lockup_unlock", "lockup_upgrade", "supercharger_deposit",
  "supercharger_withdrawal", "crypto_to_exchange_transfer", "exchange_to_crypto_transfer", "dynamic_coin_swap_bonus_exchange_deposit",
]);

export function parseCryptoCom(text: string): ParseResult {
  const t = readTable(text, ["timestamputc", "currency", "amount", "transactionkind"], "Crypto.com App");
  const skipped: Record<string, number> = {};
  const out: GenericRow[] = [];
  t.rows.forEach((r, i) => {
    const line = t.firstLine + i;
    const kind = (r.transactionkind ?? "").trim().toLowerCase();
    const ts = mustDate(r.timestamputc, line);
    const cur = (r.currency ?? "").trim().toUpperCase();
    const amount = num(r.amount);
    const toCur = (r.tocurrency ?? "").trim().toUpperCase();
    const toAmount = num(r.toamount);
    const usd = (r.nativecurrency ?? "").trim().toUpperCase() === "USD" ? num(r.nativeamount) : num(r.nativeamountinusd);
    const note = pick(r, ["transactiondescription"]) ?? null;
    if (!amount || INTERNAL.has(kind)) { bump(skipped, kind || "blank"); return; }
    if (toCur && toAmount) {
      const c = conversion(out.length, ts, { asset: cur, amount: abs(amount) }, { asset: toCur, amount: abs(toAmount) }, { note });
      if (c) out.push(c); else bump(skipped, kind);
      return;
    }
    if (FIAT.has(cur)) { bump(skipped, `${kind} (cash)`); return; }
    const neg = new D(amount).lt(0);
    const usdQuote = usd ? { quoteAsset: "USD", quoteAmount: abs(usd) } : {};
    if (kind === "crypto_purchase" && !neg) out.push(row(out.length, { timestamp: ts, type: "buy", asset: cur, amount, note, ...usdQuote }));
    else if (kind === "crypto_withdrawal" && neg) out.push(row(out.length, { timestamp: ts, type: "withdrawal", asset: cur, amount, note }));
    else if (kind === "crypto_deposit" && !neg) out.push(row(out.length, { timestamp: ts, type: "deposit", asset: cur, amount, note }));
    else if (INCOME.has(kind) && !neg) out.push(row(out.length, { timestamp: ts, type: "income", asset: cur, amount, note, subtype: STAKING.has(kind) ? "staking" : null }));
    else bump(skipped, kind || "blank");
  });
  return { rows: out, skipped };
}
