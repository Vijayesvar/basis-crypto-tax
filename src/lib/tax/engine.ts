/**
 * Tax engine. Pure functions, no I/O, deterministic: same input, same output.
 * The engine processes the full history and returns every lot, event and warning.
 * Callers filter events to the tax year for reports.
 */
import { D, type Dec, ZERO, fmtUsd, fmtAmount } from "@/lib/util/decimal";
import { assetFamily, isFiat } from "@/config/assets";
import { holdingTerm } from "./holding";
import type {
  DisposalEvent, EngineFee, EngineInput, EngineMovement, EngineResult, EngineTx, EngineWarning,
  IncomeType, Lot, LotOrigin, MissingBasis, Settings, TaxEvent,
} from "./types";

interface Piece {
  lot: Lot;
  amount: Dec;
  basis: Dec;
}

interface InternalLot extends Lot {
  remainingBasis: Dec;
}

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Split a total across weights proportionally. The last share takes the remainder so the parts sum exactly. */
export function allocate(total: Dec, weights: Dec[]): Dec[] {
  if (weights.length === 0) return [];
  const sumW = weights.reduce((a, b) => a.plus(b), new D(0));
  const out: Dec[] = [];
  let used = new D(0);
  for (let i = 0; i < weights.length; i++) {
    if (i === weights.length - 1) {
      out.push(total.minus(used));
    } else {
      const part = sumW.isZero() ? total.div(weights.length) : total.mul(weights[i]!).div(sumW);
      out.push(part);
      used = used.plus(part);
    }
  }
  return out;
}

function valueWeights(legs: { valueUsd: Dec | null; amount: Dec }[]): Dec[] {
  if (legs.length > 0 && legs.every((l) => l.valueUsd && l.valueUsd.gt(0))) return legs.map((l) => l.valueUsd!);
  if (legs.length > 0 && new Set(legs.map((l) => (l as EngineMovement).assetKey ? assetFamily((l as EngineMovement).assetKey) : "")).size === 1) {
    return legs.map((l) => l.amount);
  }
  return legs.map(() => new D(1));
}

/** Merge matched pairs (exchange withdrawal + on-chain receive, bridge out + bridge in) into one logical transfer. */
function mergePairs(txs: EngineTx[]): EngineTx[] {
  const byId = new Map(txs.map((t) => [t.id, t]));
  const consumed = new Set<string>();
  const out: EngineTx[] = [];
  for (const t of txs) {
    if (consumed.has(t.id)) continue;
    const pairId = t.details?.pairTransactionId;
    const pair = pairId ? byId.get(pairId) : undefined;
    if (pair && !consumed.has(pair.id) && pair.details?.pairTransactionId === t.id) {
      // The half that sends is the primary record; it keeps its id and category.
      const tHasOut = t.movements.some((m) => m.direction === "out");
      const [primary, secondary] = tHasOut ? [t, pair] : [pair, t];
      consumed.add(t.id);
      consumed.add(pair.id);
      out.push({
        ...primary,
        timestamp: primary.timestamp < secondary.timestamp ? primary.timestamp : secondary.timestamp,
        movements: [...primary.movements, ...secondary.movements],
        fees: [...primary.fees, ...secondary.fees],
        details: { ...primary.details, pairTransactionId: secondary.id },
      });
      continue;
    }
    out.push(t);
  }
  return out;
}

export function runEngine(input: EngineInput): EngineResult {
  const settings: Settings = input.settings;
  const tz = settings.timezone;
  const lots: InternalLot[] = [];
  const pools = new Map<string, InternalLot[]>();
  const events: TaxEvent[] = [];
  const warnings: EngineWarning[] = [];
  const missingBasis: MissingBasis[] = [];
  const txEffects: Record<string, string> = {};

  const poolKey = (sourceId: string, assetKey: string) => `${sourceId}|${assetKey}`;

  const lotCounter = new Map<string, number>();
  function newLot(
    txId: string, sourceId: string, assetKey: string, acquiredAt: Date, amount: Dec, basis: Dec,
    origin: LotOrigin, parentLotId: string | null, originTransactionId: string | null = txId,
  ): InternalLot {
    const n = (lotCounter.get(txId) ?? 0) + 1;
    lotCounter.set(txId, n);
    const lot: InternalLot = {
      id: `lot:${txId}:${n}`, sourceId, assetKey, acquiredAt, amount, remaining: amount, costBasisUsd: basis,
      remainingBasis: basis, origin, originTransactionId, parentLotId,
    };
    lots.push(lot);
    const k = poolKey(sourceId, assetKey);
    if (!pools.has(k)) pools.set(k, []);
    pools.get(k)!.push(lot);
    return lot;
  }

  function orderedPool(sourceId: string, assetKey: string): InternalLot[] {
    const pool = (pools.get(poolKey(sourceId, assetKey)) ?? []).filter((l) => l.remaining.gt(0));
    if (settings.lotMethod === "HIFO") {
      return pool.sort((a, b) => {
        const ua = a.amount.isZero() ? ZERO : a.costBasisUsd.div(a.amount);
        const ub = b.amount.isZero() ? ZERO : b.costBasisUsd.div(b.amount);
        const c = ub.cmp(ua);
        if (c !== 0) return c;
        return a.acquiredAt.getTime() - b.acquiredAt.getTime() || cmpStr(a.id, b.id);
      });
    }
    return pool.sort((a, b) => a.acquiredAt.getTime() - b.acquiredAt.getTime() || cmpStr(a.id, b.id));
  }

  /** Remove `amount` of an asset from a source. A shortfall becomes an unknown-basis piece ($0, acquired now). */
  function consume(txId: string, sourceId: string, assetKey: string, amount: Dec, at: Date): { pieces: Piece[]; shortfall: Dec } {
    const pieces: Piece[] = [];
    let need = amount;
    for (const lot of orderedPool(sourceId, assetKey)) {
      if (need.lte(0)) break;
      const take = D.min(need, lot.remaining);
      let basis: Dec;
      if (take.eq(lot.remaining)) {
        basis = lot.remainingBasis; // consume what is left exactly, no drift
      } else {
        basis = lot.costBasisUsd.mul(take).div(lot.amount);
      }
      lot.remaining = lot.remaining.minus(take);
      lot.remainingBasis = lot.remainingBasis.minus(basis);
      pieces.push({ lot, amount: take, basis });
      need = need.minus(take);
    }
    let shortfall = new D(0);
    if (need.gt(0)) {
      shortfall = need;
      const lot = newLot(txId, sourceId, assetKey, at, need, new D(0), "unknown_basis", null);
      lot.remaining = new D(0);
      lot.remainingBasis = new D(0);
      pieces.push({ lot, amount: need, basis: new D(0) });
    }
    return { pieces, shortfall };
  }

  function dispose(t: EngineTx, leg: { sourceId: string; assetKey: string; symbol: string; amount: Dec }, proceeds: Dec, isFee: boolean): DisposalEvent[] {
    const { pieces } = consume(t.id, leg.sourceId, leg.assetKey, leg.amount, t.timestamp);
    const shares = allocate(proceeds, pieces.map((p) => p.amount));
    const out: DisposalEvent[] = [];
    let unknownAmt = new D(0);
    let unknownProceeds = new D(0);
    pieces.forEach((p, i) => {
      const pr = shares[i]!;
      const basisUnknown = p.lot.origin === "unknown_basis";
      if (basisUnknown) {
        unknownAmt = unknownAmt.plus(p.amount);
        unknownProceeds = unknownProceeds.plus(pr);
      }
      const ev: DisposalEvent = {
        kind: "disposal", transactionId: t.id, sourceId: leg.sourceId, assetKey: leg.assetKey, symbol: leg.symbol,
        amount: p.amount, acquiredAt: p.lot.acquiredAt, disposedAt: t.timestamp, proceedsUsd: pr, costBasisUsd: p.basis,
        gainUsd: pr.minus(p.basis), term: holdingTerm(p.lot.acquiredAt, t.timestamp, tz), lotId: p.lot.id, basisUnknown, isFee,
      };
      events.push(ev);
      out.push(ev);
    });
    if (unknownAmt.gt(0)) {
      if (isFee) {
        warnings.push({ transactionId: t.id, code: "fee_shortfall", message: `Gas of ${fmtAmount(unknownAmt)} ${leg.symbol} had no matching purchase, so its cost is $0.` });
      } else {
        missingBasis.push({ transactionId: t.id, sourceId: leg.sourceId, assetKey: leg.assetKey, symbol: leg.symbol, shortfall: unknownAmt, disposedAt: t.timestamp, proceedsUsd: unknownProceeds });
        warnings.push({ transactionId: t.id, code: "unknown_basis", message: `${fmtAmount(unknownAmt)} ${leg.symbol} has no known purchase, so its cost is treated as $0.` });
      }
    }
    return out;
  }

  function legValue(t: EngineTx, m: { valueUsd: Dec | null; symbol: string }): Dec {
    if (m.valueUsd) return m.valueUsd;
    warnings.push({ transactionId: t.id, code: "missing_price", message: `No price for ${m.symbol}, so its value is treated as $0.` });
    return new D(0);
  }

  function feeUsd(t: EngineTx): Dec {
    return t.fees.reduce((a, f) => a.plus(f.valueUsd ?? ZERO), new D(0));
  }

  /** Spend crypto fees: a small disposal at FMV when gasDisposal is on, otherwise lots just shrink. */
  function spendFees(t: EngineTx): DisposalEvent[] {
    const out: DisposalEvent[] = [];
    for (const f of t.fees as EngineFee[]) {
      if (isFiat(f.assetKey) || f.amount.lte(0)) continue;
      if (settings.gasDisposal) {
        out.push(...dispose(t, f, f.valueUsd ?? ZERO, true));
      } else {
        consume(t.id, f.sourceId, f.assetKey, f.amount, t.timestamp);
      }
    }
    return out;
  }

  function acquire(t: EngineTx, ins: EngineMovement[], totalBasis: Dec, origin: LotOrigin) {
    const shares = allocate(totalBasis, valueWeights(ins));
    ins.forEach((m, i) => newLot(t.id, m.sourceId, m.assetKey, t.timestamp, m.amount, shares[i]!, origin, null));
  }

  /** Treat as a disposal of every crypto out leg at FMV and an acquisition of every in leg at FMV. */
  function swap(t: EngineTx, outs: EngineMovement[], ins: EngineMovement[], proceedsOverride?: Dec): DisposalEvent[] {
    const result: DisposalEvent[] = [];
    const values = outs.map((m) => legValue(t, m));
    let total = proceedsOverride ?? values.reduce((a, b) => a.plus(b), new D(0));
    if (settings.feeTreatment === "adjust") total = total.minus(feeUsd(t));
    const shares = proceedsOverride || settings.feeTreatment === "adjust" ? allocate(total, values.some((v) => v.gt(0)) ? values : outs.map((o) => o.amount)) : values;
    outs.forEach((m, i) => result.push(...dispose(t, m, shares[i]!, false)));
    for (const m of ins) newLot(t.id, m.sourceId, m.assetKey, t.timestamp, m.amount, legValue(t, m), "swap", null);
    return result;
  }

  /**
   * Move basis and acquisition dates from out legs into in legs without a tax event.
   * Each consumed piece is split across in legs by value share, so dates survive the move.
   */
  function carry(t: EngineTx, outs: EngineMovement[], ins: EngineMovement[], origin: LotOrigin) {
    const outWeights = valueWeights(outs);
    const outShare = allocate(new D(1), outWeights);
    const allPieces: { piece: Piece; fraction: Dec }[] = [];
    outs.forEach((o, oi) => {
      const { pieces } = consume(t.id, o.sourceId, o.assetKey, o.amount, t.timestamp);
      for (const p of pieces) allPieces.push({ piece: p, fraction: outShare[oi]!.mul(p.amount).div(o.amount) });
    });
    const inShare = allocate(new D(1), valueWeights(ins));
    ins.forEach((inLeg, ii) => {
      for (const { piece, fraction } of allPieces) {
        const origin2: LotOrigin = piece.lot.origin === "unknown_basis" ? "unknown_basis" : origin;
        newLot(t.id, inLeg.sourceId, inLeg.assetKey, piece.lot.acquiredAt, inLeg.amount.mul(fraction), piece.basis.mul(inShare[ii]!), origin2, piece.lot.id);
      }
    });
  }

  /** Self-transfer: pair outs and ins by asset family; unmatched sides are flagged. */
  function selfTransfer(t: EngineTx, outs: EngineMovement[], ins: EngineMovement[]) {
    const families = [...new Set([...outs, ...ins].map((m) => assetFamily(m.assetKey)))].sort();
    for (const fam of families) {
      const o = outs.filter((m) => assetFamily(m.assetKey) === fam);
      const i = ins.filter((m) => assetFamily(m.assetKey) === fam);
      if (o.length && i.length) {
        carry(t, o, i, "transfer_in");
      } else if (o.length) {
        for (const m of o) consume(t.id, m.sourceId, m.assetKey, m.amount, t.timestamp);
        warnings.push({ transactionId: t.id, code: "untracked_out", message: `${o.map((m) => `${fmtAmount(m.amount)} ${m.symbol}`).join(", ")} moved to a wallet that isn't added here, so its cost basis leaves your tracked wallets.` });
      } else {
        for (const m of i) newLot(t.id, m.sourceId, m.assetKey, t.timestamp, m.amount, new D(0), "unknown_basis", null);
        warnings.push({ transactionId: t.id, code: "untracked_in", message: `${i.map((m) => `${fmtAmount(m.amount)} ${m.symbol}`).join(", ")} arrived from a wallet that isn't added here, so its cost is treated as $0 until that wallet is added.` });
      }
    }
  }

  function income(t: EngineTx, ins: EngineMovement[], incomeType: IncomeType) {
    for (const m of ins) {
      const v = legValue(t, m);
      events.push({ kind: "income", transactionId: t.id, sourceId: m.sourceId, assetKey: m.assetKey, symbol: m.symbol, amount: m.amount, receivedAt: t.timestamp, valueUsd: v, incomeType });
      newLot(t.id, m.sourceId, m.assetKey, t.timestamp, m.amount, v, "income", null);
    }
  }

  function describe(t: EngineTx, before: number): string {
    const evs = events.slice(before).filter((e) => e.transactionId === t.id);
    if (evs.length === 0) return "No tax event";
    const parts: string[] = [];
    const disp = evs.filter((e): e is DisposalEvent => e.kind === "disposal");
    const main = disp.filter((e) => !e.isFee);
    const fee = disp.filter((e) => e.isFee);
    if (main.length) {
      const g = main.reduce((a, e) => a.plus(e.gainUsd), new D(0));
      parts.push(`${g.isNegative() ? "Loss" : "Gain"} ${fmtUsd(g.abs())} on disposal${main.some((e) => e.basisUnknown) ? " (some cost unknown)" : ""}`);
    }
    if (fee.length) {
      const g = fee.reduce((a, e) => a.plus(e.gainUsd), new D(0));
      parts.push(`gas disposal ${g.isNegative() ? "loss" : "gain"} ${fmtUsd(g.abs())}`);
    }
    const inc = evs.filter((e) => e.kind === "income");
    if (inc.length) parts.push(`Income ${fmtUsd(inc.reduce((a, e) => a.plus((e as { valueUsd: Dec }).valueUsd), new D(0)))}`);
    return parts.join("; ");
  }

  // --- Timeline ---------------------------------------------------------------
  const merged = mergePairs(input.transactions);

  type Item = { kind: "tx"; tx: EngineTx } | { kind: "manual"; lot: NonNullable<EngineInput["manualLots"]>[number] };
  const items: Item[] = [
    ...merged.map((tx) => ({ kind: "tx" as const, tx: { ...tx, movements: [...tx.movements].sort((a, b) => cmpStr(a.id, b.id)) } })),
    ...(input.manualLots ?? []).map((lot) => ({ kind: "manual" as const, lot })),
  ];
  const ts = (i: Item) => (i.kind === "tx" ? i.tx.timestamp.getTime() : i.lot.acquiredAt.getTime());
  const key = (i: Item) => (i.kind === "tx" ? i.tx.txHash : `manual:${i.lot.id}`);
  const id = (i: Item) => (i.kind === "tx" ? (i.tx.movements[0]?.id ?? i.tx.id) : i.lot.id);
  items.sort((a, b) => ts(a) - ts(b) || cmpStr(key(a), key(b)) || cmpStr(id(a), id(b)));

  for (const item of items) {
    if (item.kind === "manual") {
      const l = item.lot;
      newLot(`manual:${l.id}`, l.sourceId, l.assetKey, l.acquiredAt, l.amount, l.costBasisUsd, "purchase", null, null);
      continue;
    }
    const t = item.tx;
    const before = events.length;
    const outs = t.movements.filter((m) => m.direction === "out" && !isFiat(m.assetKey));
    const ins = t.movements.filter((m) => m.direction === "in" && !isFiat(m.assetKey));
    const fiatOut = t.movements.filter((m) => m.direction === "out" && isFiat(m.assetKey)).reduce((a, m) => a.plus(m.amount), new D(0));
    const fiatIn = t.movements.filter((m) => m.direction === "in" && isFiat(m.assetKey)).reduce((a, m) => a.plus(m.amount), new D(0));
    const proceedsOverride = t.details?.proceedsUsd ? new D(t.details.proceedsUsd) : undefined;

    switch (t.category) {
      case "spam":
        txEffects[t.id] = "Ignored (spam)";
        continue;
      case "unknown":
        warnings.push({ transactionId: t.id, code: "unresolved", message: "This transaction still needs an answer, so it was left out." });
        txEffects[t.id] = "Left out until answered";
        continue;
      case "buy": {
        if (outs.length) {
          swap(t, outs, ins);
        } else {
          let basis = fiatOut.gt(0) ? fiatOut : ins.reduce((a, m) => a.plus(legValue(t, m)), new D(0));
          if (settings.feeTreatment === "adjust") basis = basis.plus(feeUsd(t));
          acquire(t, ins, basis, "purchase");
        }
        break;
      }
      case "sell": {
        const proceeds = proceedsOverride ?? (fiatIn.gt(0) ? fiatIn : undefined);
        swap(t, outs, ins, proceeds);
        break;
      }
      case "swap":
        swap(t, outs, ins, proceedsOverride);
        break;
      case "self_transfer":
        selfTransfer(t, outs, ins);
        break;
      case "bridge":
        if (settings.bridgeAsSelfTransfer) selfTransfer(t, outs, ins);
        else swap(t, outs, ins);
        break;
      case "wrap":
        if (settings.wrapTaxable) swap(t, outs, ins);
        else if (outs.length && ins.length) carry(t, outs, ins, "wrap");
        else selfTransfer(t, outs, ins);
        break;
      case "lp_deposit":
      case "lp_withdrawal":
      case "stake_deposit":
      case "stake_withdrawal":
        if (settings.depositTaxable) swap(t, outs, ins);
        else if (outs.length && ins.length) carry(t, outs, ins, "wrap");
        else selfTransfer(t, outs, ins);
        break;
      case "income_airdrop":
        income(t, ins, "airdrop");
        break;
      case "income_staking":
        income(t, ins, "staking");
        break;
      case "income_other":
        income(t, ins, t.details?.incomeType ?? "other");
        break;
      case "payment_sent":
        for (const m of outs) dispose(t, m, legValue(t, m), false);
        break;
      case "gift_sent":
        for (const m of outs) consume(t.id, m.sourceId, m.assetKey, m.amount, t.timestamp);
        warnings.push({ transactionId: t.id, code: "gift_sent", message: "Gift sent: the coins leave your lots with no gain recorded. Large gifts can have gift tax rules, which this software does not cover." });
        break;
      case "gift_received": {
        if (t.details?.giftBasisUsd) {
          acquire(t, ins, new D(t.details.giftBasisUsd), "transfer_in");
        } else {
          acquire(t, ins, ins.reduce((a, m) => a.plus(legValue(t, m)), new D(0)), "transfer_in");
          if (!t.details?.refund) warnings.push({ transactionId: t.id, code: "gift_basis_fmv", message: "Gift received without the giver's cost, so market value on the day was used as your cost." });
        }
        break;
      }
      case "fee_only":
        break;
    }
    spendFees(t);
    txEffects[t.id] = describe(t, before);
  }

  // Paired halves that were merged report the same effect as their primary.
  for (const t of merged) {
    const pid = t.details?.pairTransactionId;
    if (pid && txEffects[pid] === undefined) txEffects[pid] = txEffects[t.id] ?? "No tax event";
  }

  return {
    lots: lots.map(({ remainingBasis: _rb, ...l }) => l),
    events,
    warnings,
    missingBasis,
    txEffects,
  };
}
