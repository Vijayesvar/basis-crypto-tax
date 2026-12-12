import { fmtAmount, fmtUsd } from "@/lib/util/decimal";
import { isFiat } from "@/config/assets";
import { ownKey } from "@/lib/normalize/types";
import type { ClassifyContext, ClassifyTx, CMovement } from "./types";

export function shortAddr(a: string | null | undefined): string {
  if (!a) return "an unknown address";
  return a.length > 14 ? `${a.slice(0, 6)}...${a.slice(-4)}` : a;
}

export function walletLabel(ctx: ClassifyContext, sourceId: string): string {
  return ctx.sourceLabels[sourceId] ?? "your wallet";
}

/** "your wallet 'Ledger'", "Uniswap Universal Router" or "0x12ab...9f3e" */
export function counterpartyLabel(ctx: ClassifyContext, tx: ClassifyTx, cp: string | null): string {
  if (!cp) return tx.chain.startsWith("exchange:") ? "an outside address" : "an unknown address";
  const ownSource = ctx.own.get(ownKey(tx.chain, cp));
  if (ownSource) return `your wallet '${walletLabel(ctx, ownSource)}'`;
  const reg = ctx.registry.get(tx.chain, cp);
  if (reg) return reg.label;
  return shortAddr(cp);
}

export function legText(m: CMovement): string {
  return `${fmtAmount(m.amount)} ${m.symbol}${m.valueUsd ? ` (${fmtUsd(m.valueUsd)})` : ""}`;
}

export function legsSummary(tx: ClassifyTx): string {
  const outs = tx.movements.filter((m) => m.direction === "out" && !isFiat(m.assetKey));
  const ins = tx.movements.filter((m) => m.direction === "in" && !isFiat(m.assetKey));
  const parts: string[] = [];
  if (outs.length) parts.push(`out ${outs.map((m) => `${fmtAmount(m.amount)} ${m.symbol}`).join(", ")}`);
  if (ins.length) parts.push(`in ${ins.map((m) => `${fmtAmount(m.amount)} ${m.symbol}`).join(", ")}`);
  return parts.join(" / ") || "gas only";
}

export function usdInvolved(tx: ClassifyTx) {
  const vals = tx.movements.filter((m) => !isFiat(m.assetKey)).map((m) => m.valueUsd);
  return vals.reduce<import("@/lib/util/decimal").Dec | null>((a, v) => (v ? (a ? a.plus(v) : v) : a), null);
}
