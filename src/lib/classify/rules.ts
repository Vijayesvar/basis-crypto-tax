/**
 * Rules engine. Ordered list, first match wins. Each rule returns category, confidence,
 * a plain-English rationale written for the user, and details.
 */
import { assetFamily, isFiat, isNative, isWrappedNative } from "@/config/assets";
import { ownKey } from "@/lib/normalize/types";
import type { Category } from "@/lib/tax/types";
import { counterpartyLabel, legText, walletLabel } from "./describe";
import type { ClassifyContext, ClassifyTx, ClassResult, CMovement } from "./types";

type Rule = { id: string; run: (tx: ClassifyTx, ctx: ClassifyContext) => Omit<ClassResult, "source" | "ruleId" | "model"> | null };

const crypto = (tx: ClassifyTx) => tx.movements.filter((m) => !isFiat(m.assetKey));
const outsOf = (tx: ClassifyTx) => crypto(tx).filter((m) => m.direction === "out");
const insOf = (tx: ClassifyTx) => crypto(tx).filter((m) => m.direction === "in");
const isOwn = (ctx: ClassifyContext, tx: ClassifyTx, a: string | null) => Boolean(a && ctx.own.has(ownKey(tx.chain, a)));

const SPAM_TEXT = /(https?:\/\/|www\.|t\.me\/|\.(com|io|org|xyz|net|app|site|claims?|gift|top)\b|claim|visit|reward\s*pool)/i;

function isSpamLeg(m: CMovement, tx: ClassifyTx, ctx: ClassifyContext): boolean {
  if (m.direction !== "in" || isNative(m.assetKey)) return false;
  const name = `${tx.meta.tokenNames?.[m.assetKey] ?? ""} ${m.symbol}`;
  if (SPAM_TEXT.test(name)) return true;
  const unpriced = !m.valueUsd || m.priceSource === "missing";
  const fanout = (tx.meta.recipientCounts?.[m.assetKey] ?? 0) >= ctx.settings.spamThresholdRecipients;
  return unpriced && fanout;
}

const incomeCategory = (tx: ClassifyTx): Category => (tx.meta.csvSubtype === "staking" ? "income_staking" : "income_other");

export const RULES: Rule[] = [
  {
    id: "R1",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      const ins = insOf(tx);
      if (!outs.length || !ins.length) return null;
      if (!outs.every((m) => isOwn(ctx, tx, m.counterparty)) || !ins.every((m) => isOwn(ctx, tx, m.counterparty))) return null;
      const from = walletLabel(ctx, outs[0]!.sourceId);
      const to = walletLabel(ctx, ins[0]!.sourceId);
      return {
        category: "self_transfer", confidence: 0.99, details: {},
        rationale: `Sent from your wallet '${from}' to your wallet '${to}'. Moving crypto between your own wallets isn't taxable.`,
      };
    },
  },
  {
    id: "R2",
    run: (tx, ctx) => {
      const legs = crypto(tx);
      if (!legs.length) return null;
      const spamIn = legs.filter((m) => isSpamLeg(m, tx, ctx));
      const allKnownSpam = legs.every((m) => ctx.spamAssets.has(m.assetKey));
      if ((spamIn.length && spamIn.length === legs.length) || allKnownSpam) {
        const sym = (spamIn[0] ?? legs[0]!).symbol;
        return {
          category: "spam", confidence: 0.97, details: {},
          rationale: `Unsolicited ${sym} token with no market price${spamIn.length ? " that looks like a mass airdrop or a link to a scam site" : ""}. Spam tokens are ignored.`,
        };
      }
      return null;
    },
  },
  {
    id: "R3",
    run: (tx, ctx) => {
      const p = ctx.pairs.get(tx.id);
      if (!p || p.kind !== "exchange") return null;
      const leg = crypto(tx)[0];
      const side = leg?.direction === "out" ? "left" : "arrived in";
      return {
        category: "self_transfer", confidence: p.hashMatch ? 0.99 : 0.97, details: { pairTransactionId: p.pairTransactionId, hashMatch: p.hashMatch },
        rationale: `${leg ? legText(leg) : "This"} ${side} '${walletLabel(ctx, leg?.sourceId ?? "")}' and matches a transfer on your other account${p.hashMatch ? " with the same transaction hash" : " (same asset, similar amount, within 6 hours)"}. Moving crypto between your own accounts isn't taxable.`,
      };
    },
  },
  {
    id: "R4",
    run: (tx, ctx) => {
      const p = ctx.pairs.get(tx.id);
      if (!p || p.kind !== "bridge") return null;
      return {
        category: "self_transfer", confidence: 0.95, details: { pairTransactionId: p.pairTransactionId, bridge: p.label },
        rationale: `Bridged through ${p.label ?? "a bridge"} and the same asset arrived in your wallet on the other chain shortly after. Treated as a move between your own wallets.`,
      };
    },
  },
  {
    id: "R5",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      const ins = insOf(tx);
      if (outs.length !== 1 || ins.length !== 1) return null;
      const o = outs[0]!;
      const i = ins[0]!;
      const wrapper = [tx.toAddress, o.counterparty, i.counterparty].map((a) => ctx.registry.get(tx.chain, a)).find((r) => r?.kind === "wrapper");
      if (!wrapper || assetFamily(o.assetKey) !== assetFamily(i.assetKey) || !o.amount.eq(i.amount)) return null;
      const pair = (isNative(o.assetKey) && isWrappedNative(i.assetKey)) || (isWrappedNative(o.assetKey) && isNative(i.assetKey));
      if (!pair) return null;
      return {
        category: "wrap", confidence: 0.98, details: { wrapper: wrapper.label },
        rationale: `${isNative(o.assetKey) ? "Wrapped" : "Unwrapped"} ${legText(o)} into ${i.symbol} 1:1 using the ${wrapper.label} contract.`,
      };
    },
  },
  {
    id: "R6",
    run: (tx) => {
      if (!tx.chain.startsWith("exchange:")) return null;
      const map: Record<string, Category> = { buy: "buy", sell: "sell", trade: "swap", income: incomeCategory(tx) };
      const cat = map[tx.meta.csvType ?? ""];
      if (!cat) return null;
      const legs = crypto(tx);
      const words: Record<string, string> = {
        buy: `Bought ${legs.map(legText).join(", ")} on the exchange with dollars.`,
        sell: `Sold ${legs.map(legText).join(", ")} on the exchange for dollars.`,
        swap: `Converted one crypto into another on the exchange: ${legs.map((m) => `${m.direction === "out" ? "gave" : "got"} ${legText(m)}`).join(", ")}.`,
        income_staking: `Staking reward of ${legs.map(legText).join(", ")} paid by the exchange.`,
        income_other: `Reward income of ${legs.map(legText).join(", ")} from the exchange.`,
      };
      return { category: cat, confidence: 0.99, details: {}, rationale: words[cat] ?? "Exchange row." };
    },
  },
  {
    // Added after review: deposits to a known staking or lending contract (Lido, Rocket Pool, Aave) are
    // matched from the registry, which is cheaper and easier to defend than asking the AI.
    id: "R14",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      const ins = insOf(tx);
      if (outs.length !== 1 || ins.length !== 1) return null;
      const o = outs[0]!;
      const i = ins[0]!;
      if (assetFamily(o.assetKey) === assetFamily(i.assetKey)) return null;
      const isPool = (a: string | null) => { const r = ctx.registry.get(tx.chain, a); return r && (r.kind === "staking" || r.kind === "lending") ? r : null; };
      const into = isPool(tx.toAddress) ?? isPool(o.counterparty);
      if (into && !(isPool(i.counterparty) && isPool(o.counterparty))) {
        return {
          category: "stake_deposit", confidence: 0.97, details: { protocol: into.label },
          rationale: `Deposited ${legText(o)} into ${into.label} and received ${legText(i)} back as a receipt. You still own the underlying ${o.symbol}.`,
        };
      }
      const from = isPool(i.counterparty);
      if (from && isPool(o.counterparty)) {
        return {
          category: "stake_withdrawal", confidence: 0.95, details: { protocol: from.label },
          rationale: `Returned ${legText(o)} to ${from.label} and got ${legText(i)} back. This takes your deposit out.`,
        };
      }
      return null;
    },
  },
  {
    id: "R7",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      const ins = insOf(tx);
      if (outs.length !== 1 || ins.length !== 1 || assetFamily(outs[0]!.assetKey) === assetFamily(ins[0]!.assetKey)) return null;
      const candidates = [tx.toAddress, outs[0]!.counterparty, ins[0]!.counterparty, ...(tx.meta.programIds ?? [])];
      const dex = candidates.map((a) => ctx.registry.get(tx.chain, a)).find((r) => r?.kind === "dex");
      if (!dex) return null;
      return {
        category: "swap", confidence: 0.95, details: { dex: dex.label },
        rationale: `Swapped ${legText(outs[0]!)} for ${legText(ins[0]!)} on ${dex.label}.`,
      };
    },
  },
  {
    id: "R8",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      const ins = insOf(tx);
      if (outs.length !== 1 || ins.length !== 1 || assetFamily(outs[0]!.assetKey) === assetFamily(ins[0]!.assetKey)) return null;
      return {
        category: "swap", confidence: 0.8, details: {},
        rationale: `Sent ${legText(outs[0]!)} and received ${legText(ins[0]!)} in the same transaction with ${counterpartyLabel(ctx, tx, tx.toAddress)}. This looks like a swap.`,
      };
    },
  },
  {
    id: "R9",
    run: (tx, ctx) => {
      const ins = insOf(tx);
      if (!ins.length || outsOf(tx).length) return null;
      const reg = ins.map((m) => ctx.registry.get(tx.chain, m.counterparty)).find((r) => r?.kind === "staking");
      if (!reg || !ins.every((m) => ctx.registry.get(tx.chain, m.counterparty)?.kind === "staking")) return null;
      return {
        category: "income_staking", confidence: 0.92, details: { distributor: reg.label },
        rationale: `Received ${ins.map(legText).join(", ")} from ${reg.label}, a known staking reward distributor.`,
      };
    },
  },
  {
    id: "R10",
    run: (tx, ctx) => {
      const ins = insOf(tx);
      if (!ins.length || outsOf(tx).length || tx.chain.startsWith("exchange:")) return null;
      if (!ins.every((m) => m.valueUsd && m.priceSource !== "missing")) return null;
      if (ins.some((m) => isOwn(ctx, tx, m.counterparty) || ctx.registry.get(tx.chain, m.counterparty)?.kind === "exchange")) return null;
      return {
        category: "income_airdrop", confidence: 0.7, details: {},
        rationale: `Received ${ins.map(legText).join(", ")} from ${counterpartyLabel(ctx, tx, ins[0]!.counterparty)} without sending anything back. This looks like an airdrop.`,
      };
    },
  },
  {
    id: "R11",
    run: (tx) => {
      if (crypto(tx).length || !tx.feeAmount || tx.feeAmount.isZero()) return null;
      return {
        category: "fee_only", confidence: 0.99, details: {},
        rationale: tx.meta.failed
          ? "This transaction failed, so only the network fee was paid."
          : `Only a network fee was paid${tx.methodName ? ` (${tx.methodName})` : ""}. No assets moved.`,
      };
    },
  },
  {
    id: "R12",
    run: (tx, ctx) => {
      const outs = outsOf(tx);
      if (!outs.length || insOf(tx).length) return null;
      if (outs.some((m) => isOwn(ctx, tx, m.counterparty) || ctx.registry.get(tx.chain, m.counterparty))) return null;
      return {
        category: "unknown", confidence: 0, details: {}, questionKind: "outbound_unknown",
        rationale: `Sent ${outs.map(legText).join(", ")} to ${counterpartyLabel(ctx, tx, outs[0]!.counterparty)}, which isn't one of your wallets. Only you know what this was.`,
      };
    },
  },
  {
    // Not in the original table: an exchange deposit that matched no on-chain send is something only the user can explain.
    id: "R13",
    run: (tx) => {
      if (!tx.chain.startsWith("exchange:") || tx.meta.csvType !== "deposit") return null;
      return {
        category: "unknown", confidence: 0, details: {}, questionKind: "inbound_unknown",
        rationale: `${insOf(tx).map(legText).join(", ")} arrived on the exchange from somewhere we can't see. Only you know what this was.`,
      };
    },
  },
];

export function runRules(tx: ClassifyTx, ctx: ClassifyContext): ClassResult | null {
  for (const r of RULES) {
    const res = r.run(tx, ctx);
    if (res) return { ...res, source: "rule", ruleId: r.id, model: null };
  }
  return null;
}
