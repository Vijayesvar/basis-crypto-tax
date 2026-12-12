import { D, fromBaseUnits } from "@/lib/util/decimal";
import { NATIVE_SYMBOL, WRAPPED_NATIVE, nativeKey, tokenKey } from "@/config/assets";
import { bundledMethodName } from "@/lib/providers/contractInfo";
import type { RawRow } from "@/lib/providers/types";
import { ownKey, type NormMovement, type NormTx, type OwnMap } from "./types";

type R = Record<string, string>;

/**
 * Group Etherscan-shaped txlist / tokentx / txlistinternal rows by (chain, hash) into one transaction.
 * A leg is created for every row touching an own address: out if from own, in if to own, both if both.
 */
export function normalizeEvm(rows: RawRow[], own: OwnMap): NormTx[] {
  const groups = new Map<string, RawRow[]>();
  const seen = new Set<string>();
  for (const r of rows) {
    // The same tx fetched by two own sources appears twice; keep one copy per payload kind.
    const dedupe = `${r.chain}|${r.txHash}|${r.payloadKind}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const k = `${r.chain}|${r.txHash}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }

  const out: NormTx[] = [];
  for (const [, group] of groups) {
    const chain = group[0]!.chain;
    const txHash = group[0]!.txHash;
    const sorted = [...group].sort((a, b) => (a.payloadKind < b.payloadKind ? -1 : a.payloadKind > b.payloadKind ? 1 : 0));
    const normal = sorted.find((r) => r.payloadKind === "normal")?.payload as R | undefined;
    const ownOf = (addr: string | undefined) => (addr ? own.get(ownKey(chain, addr)) : undefined);
    const nativeSym = NATIVE_SYMBOL[chain] ?? "ETH";
    const movements: NormMovement[] = [];
    const meta: NormTx["meta"] = { tokenNames: {}, recipientCounts: {} };
    let seq = 0;

    const addLegs = (from: string, to: string, assetKey: string, symbol: string, decimals: number, amount: string) => {
      if (new D(amount).isZero()) return;
      const fromOwn = ownOf(from);
      const toOwn = ownOf(to);
      if (fromOwn) movements.push({ sourceId: fromOwn, seq: seq++, direction: "out", assetKey, symbol, decimals, amount, counterparty: to?.toLowerCase() || null });
      if (toOwn) movements.push({ sourceId: toOwn, seq: seq++, direction: "in", assetKey, symbol, decimals, amount, counterparty: from?.toLowerCase() || null });
    };

    let failed = false;
    let feeAmount: string | null = null;
    let feePaidBy: string | null = null;
    if (normal) {
      failed = normal.isError === "1" || normal.txreceipt_status === "0";
      if (!failed && normal.value && normal.value !== "0") {
        addLegs(normal.from!, normal.to!, nativeKey(chain), nativeSym, 18, fromBaseUnits(normal.value, 18).toFixed());
      }
      const payer = ownOf(normal.from);
      if (payer && normal.gasUsed && normal.gasPrice) {
        feeAmount = fromBaseUnits(new D(normal.gasUsed).mul(normal.gasPrice).toFixed(), 18).toFixed();
        feePaidBy = payer;
      }
    }
    for (const r of sorted) {
      const p = r.payload as R;
      if (r.payloadKind.startsWith("token:")) {
        const decimals = Number(p.tokenDecimal || 0);
        const key = tokenKey(chain, p.contractAddress!);
        const amount = fromBaseUnits(p.value || "0", decimals).toFixed();
        meta.tokenNames![key] = p.tokenName || p.tokenSymbol || "";
        addLegs(p.from!, p.to!, key, p.tokenSymbol || "?", decimals, amount);
      } else if (r.payloadKind.startsWith("internal:")) {
        if (p.isError === "1") continue;
        addLegs(p.from!, p.to!, nativeKey(chain), nativeSym, 18, fromBaseUnits(p.value || "0", 18).toFixed());
      }
    }
    // Recipient counts per (token, sender) for the spam rule.
    const counts = new Map<string, Set<string>>();
    for (const r of sorted) {
      if (!r.payloadKind.startsWith("token:")) continue;
      const p = r.payload as R;
      const k = `${tokenKey(chain, p.contractAddress!)}|${(p.from ?? "").toLowerCase()}`;
      if (!counts.has(k)) counts.set(k, new Set());
      counts.get(k)!.add((p.to ?? "").toLowerCase());
    }
    for (const [k, set] of counts) {
      const asset = k.split("|")[0]!;
      meta.recipientCounts![asset] = Math.max(meta.recipientCounts![asset] ?? 0, set.size);
    }

    const first = sorted[0]!;
    const fp = (normal ?? (first.payload as R)) as R;
    const input = normal?.input ?? "";
    const methodSig = normal?.methodId && normal.methodId !== "0x" ? normal.methodId : input.length >= 10 ? input.slice(0, 10) : null;
    const methodName = normal?.functionName ? normal.functionName.split("(")[0]! || null : methodSig ? bundledMethodName(methodSig) : null;
    const toAddress = (fp.to || fp.contractAddress || "").toLowerCase() || null;

    synthesizeWrap(chain, toAddress, methodName, movements, meta);
    if (failed) meta.failed = true;

    out.push({
      chain, txHash, timestamp: first.timestamp,
      fromAddress: (fp.from ?? "").toLowerCase() || null, toAddress, methodSig, methodName,
      feeAsset: feeAmount ? nativeKey(chain) : null, feeSymbol: feeAmount ? nativeSym : null, feeAmount, feeValueUsd: null, feePaidBySourceId: feePaidBy,
      meta, movements,
    });
  }
  return out;
}


/**
 * WETH-style wrappers emit Deposit/Withdrawal events, not Transfer, so token lists miss the wrapped leg.
 * Add it from the native leg so the wrap shows both sides.
 */
function synthesizeWrap(chain: string, toAddress: string | null, methodName: string | null, movements: NormMovement[], meta: NormTx["meta"]) {
  const w = WRAPPED_NATIVE[chain];
  if (!w || chain === "solana" || toAddress !== w.address) return;
  const wrappedKey = tokenKey(chain, w.address);
  const native = nativeKey(chain);
  const nativeOut = movements.find((m) => m.direction === "out" && m.assetKey === native && m.counterparty === w.address);
  if (nativeOut && !movements.some((m) => m.direction === "in" && m.assetKey === wrappedKey)) {
    movements.push({ ...nativeOut, seq: movements.length, direction: "in", assetKey: wrappedKey, symbol: w.symbol, decimals: 18 });
    meta.synthesized = "wrap_in";
    return;
  }
  const nativeIn = movements.find((m) => m.direction === "in" && m.assetKey === native && m.counterparty === w.address);
  if (nativeIn && (methodName === "withdraw" || !methodName) && !movements.some((m) => m.direction === "out" && m.assetKey === wrappedKey)) {
    movements.push({ ...nativeIn, seq: movements.length, direction: "out", assetKey: wrappedKey, symbol: w.symbol, decimals: 18 });
    meta.synthesized = "unwrap_out";
  }
}
