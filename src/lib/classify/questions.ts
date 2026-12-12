import { CONFIDENCE_AUTO } from "@/config/app";
import { isFiat } from "@/config/assets";
import { D, fmtAmount, fmtUsd, type Dec } from "@/lib/util/decimal";
import { prettyDate } from "@/lib/util/time";
import { CATEGORY_LABELS, type Category, type MissingBasis } from "@/lib/tax/types";
import { counterpartyLabel, usdInvolved } from "./describe";
import type { ClassifyContext, ClassifyTx, ClassResult, QuestionKind } from "./types";

export type Effect =
  | { type: "classify"; category: Category; details?: Record<string, unknown> }
  | { type: "add_wallet"; category: Category }
  | { type: "sold_for_cash" }
  | { type: "gift_received" }
  | { type: "manual_basis" }
  | { type: "accept_unknown" }
  | { type: "set_price" }
  | { type: "zero_price" };

export interface QOption {
  value: string;
  label: string;
  effect: Effect;
  input?: "address" | "usd" | "usd_optional" | "date_usd";
  notSure?: boolean;
  explain?: string;
}

export interface QuestionDraft {
  transactionId: string | null;
  kind: QuestionKind;
  prompt: string;
  options: QOption[];
  details: Record<string, unknown>;
  priority: number;
}

const priorityOf = (v: Dec | null) => (v ? v.abs().toDecimalPlaces(0).toNumber() : 0);

function legsPhrase(tx: ClassifyTx, dir: "in" | "out") {
  const legs = tx.movements.filter((m) => m.direction === dir && !isFiat(m.assetKey));
  const amt = legs.map((m) => `${fmtAmount(m.amount)} ${m.symbol}`).join(" and ");
  const v = legs.reduce<Dec | null>((a, m) => (m.valueUsd ? (a ? a.plus(m.valueUsd) : m.valueUsd) : a), null);
  return `${amt}${v ? ` (${fmtUsd(v)})` : ""}`;
}

export function outboundQuestion(tx: ClassifyTx, ctx: ClassifyContext): QuestionDraft {
  const cp = tx.movements.find((m) => m.direction === "out")?.counterparty ?? null;
  return {
    transactionId: tx.id, kind: "outbound_unknown", priority: priorityOf(usdInvolved(tx)), details: { counterparty: cp },
    prompt: `On ${prettyDate(tx.timestamp)} you sent ${legsPhrase(tx, "out")} to ${counterpartyLabel(ctx, tx, cp)}. What was this?`,
    options: [
      { value: "own_wallet", label: "My own wallet I haven't added", effect: { type: "add_wallet", category: "self_transfer" }, input: "address", explain: "We'll add that wallet and fetch its history." },
      { value: "payment", label: "Payment for something", effect: { type: "classify", category: "payment_sent" }, explain: "Counts as selling the crypto at its market value." },
      { value: "gift", label: "Gift", effect: { type: "classify", category: "gift_sent" }, explain: "The coins leave your records with no gain recorded." },
      { value: "sold_cash", label: "Sold it for cash", effect: { type: "sold_for_cash" }, input: "usd", explain: "Tell us how many dollars you received." },
      { value: "not_sure", label: "Not sure", effect: { type: "classify", category: "payment_sent" }, notSure: true, explain: "We'll treat it as a sale at market value, the conservative choice." },
    ],
  };
}

export function inboundQuestion(tx: ClassifyTx, ctx: ClassifyContext): QuestionDraft {
  const cp = tx.movements.find((m) => m.direction === "in")?.counterparty ?? null;
  return {
    transactionId: tx.id, kind: "inbound_unknown", priority: priorityOf(usdInvolved(tx)), details: { counterparty: cp },
    prompt: `On ${prettyDate(tx.timestamp)} you received ${legsPhrase(tx, "in")} from ${counterpartyLabel(ctx, tx, cp)}. What was this?`,
    options: [
      { value: "airdrop", label: "Airdrop or reward (income)", effect: { type: "classify", category: "income_airdrop" }, explain: "Counted as income at market value on the day." },
      { value: "own_wallet", label: "From my own wallet I haven't added", effect: { type: "add_wallet", category: "self_transfer" }, input: "address", explain: "We'll add that wallet and carry its cost basis over." },
      { value: "gift", label: "Gift", effect: { type: "gift_received" }, input: "usd_optional", explain: "If you know what the giver originally paid, enter it." },
      { value: "refund", label: "Refund of something I sent", effect: { type: "classify", category: "gift_received", details: { refund: true } }, explain: "Not income. Your cost is the market value on the day." },
      { value: "not_sure", label: "Not sure", effect: { type: "classify", category: "income_other" }, notSure: true, explain: "We'll treat it as income, the conservative choice." },
    ],
  };
}

/** Conservative default for "Not sure" on a classification check: never reduces reported tax. */
function notSureCategory(tx: ClassifyTx): Category {
  const outs = tx.movements.filter((m) => m.direction === "out" && !isFiat(m.assetKey)).length;
  const ins = tx.movements.filter((m) => m.direction === "in" && !isFiat(m.assetKey)).length;
  if (outs && ins) return "swap";
  if (outs) return "payment_sent";
  if (ins) return "income_other";
  return "fee_only";
}

function shapeAlternatives(tx: ClassifyTx): Category[] {
  const outs = tx.movements.filter((m) => m.direction === "out" && !isFiat(m.assetKey)).length;
  const ins = tx.movements.filter((m) => m.direction === "in" && !isFiat(m.assetKey)).length;
  if (outs && ins) return ["swap", "stake_deposit", "lp_deposit", "self_transfer"];
  if (outs) return ["payment_sent", "self_transfer", "gift_sent"];
  if (ins) return ["income_airdrop", "income_other", "gift_received"];
  return ["fee_only"];
}

export function classificationCheck(tx: ClassifyTx, res: ClassResult, guess: ClassResult | null): QuestionDraft {
  const cats: Category[] = [];
  for (const c of [res.category, guess?.category, ...shapeAlternatives(tx)]) {
    if (c && c !== "unknown" && !cats.includes(c) && cats.length < 3) cats.push(c);
  }
  const ns = notSureCategory(tx);
  return {
    transactionId: tx.id, kind: "classification_check", priority: priorityOf(usdInvolved(tx)), details: { aiCategory: res.category, aiConfidence: res.confidence },
    prompt: res.questionForUser ?? `What was this transaction on ${prettyDate(tx.timestamp)}?`,
    options: [
      ...cats.map((c) => ({ value: c, label: CATEGORY_LABELS[c], effect: { type: "classify" as const, category: c } })),
      { value: "not_sure", label: "Not sure", effect: { type: "classify", category: ns }, notSure: true, explain: `We'll treat it as "${CATEGORY_LABELS[ns]}", the conservative choice.` },
    ],
  };
}

export function missingBasisQuestion(mb: MissingBasis, label: string): QuestionDraft {
  return {
    transactionId: mb.transactionId, kind: "missing_basis", priority: priorityOf(mb.proceedsUsd),
    details: { sourceId: mb.sourceId, assetKey: mb.assetKey, symbol: mb.symbol, shortfall: mb.shortfall.toFixed() },
    prompt: `You sold or spent ${mb.symbol} from '${label}' on ${prettyDate(mb.disposedAt)} but we can't see where ${fmtAmount(mb.shortfall)} ${mb.symbol} came from. Where did it come from?`,
    options: [
      { value: "bought_exchange", label: "Bought it on an exchange", effect: { type: "manual_basis" }, input: "date_usd", explain: "Enter roughly when, and the total you paid." },
      { value: "own_wallet", label: "From a wallet I haven't added", effect: { type: "add_wallet", category: "self_transfer" }, input: "address", explain: "We'll add that wallet and fetch its history." },
      { value: "dont_know", label: "I don't know", effect: { type: "accept_unknown" }, notSure: true, explain: "We'll use $0 as the cost and flag it. That's the conservative choice." },
    ],
  };
}

export function missingPriceQuestion(tx: ClassifyTx, assetKey: string, symbol: string, amount: Dec): QuestionDraft {
  return {
    transactionId: tx.id, kind: "missing_price", priority: 0, details: { assetKey, symbol, amount: amount.toFixed() },
    prompt: `We couldn't find a price for ${symbol} on ${prettyDate(tx.timestamp)}. What was ${fmtAmount(amount)} ${symbol} worth?`,
    options: [
      { value: "enter_usd", label: "Enter the USD value", effect: { type: "set_price" }, input: "usd" },
      { value: "worthless", label: "It's worthless (treat as $0)", effect: { type: "zero_price" } },
      { value: "not_sure", label: "Not sure", effect: { type: "zero_price" }, notSure: true, explain: "We'll treat it as $0 and list it on the review screen." },
    ],
  };
}

/** Which classification results need a question, and of what kind. */
export function questionFor(tx: ClassifyTx, res: ClassResult, guess: ClassResult | null, ctx: ClassifyContext): QuestionDraft | null {
  if (res.source === "user") return null;
  if (res.questionKind === "outbound_unknown") return outboundQuestion(tx, ctx);
  if (res.questionKind === "inbound_unknown") return inboundQuestion(tx, ctx);
  if (res.category !== "unknown" && res.confidence >= CONFIDENCE_AUTO) return null;
  const outs = tx.movements.filter((m) => m.direction === "out" && !isFiat(m.assetKey)).length;
  const ins = tx.movements.filter((m) => m.direction === "in" && !isFiat(m.assetKey)).length;
  if (res.category === "unknown" && outs && !ins) return outboundQuestion(tx, ctx);
  if (res.category === "unknown" && ins && !outs) return inboundQuestion(tx, ctx);
  return classificationCheck(tx, res, guess);
}

export const ZERO_PRIORITY = new D(0);
