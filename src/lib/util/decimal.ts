import Decimal from "decimal.js";

// Precision 40 for all internal math. Final USD outputs round with ROUND_HALF_EVEN.
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });
export type Dec = InstanceType<typeof D>;

export const ZERO = new D(0);

export function dec(v: Decimal.Value | null | undefined): Dec {
  if (v === null || v === undefined || v === "") return new D(0);
  return new D(v);
}

export function decOrNull(v: Decimal.Value | null | undefined): Dec | null {
  if (v === null || v === undefined || v === "") return null;
  return new D(v);
}

/** Round to cents, banker's rounding. */
export function cents(v: Dec): Dec {
  return v.toDecimalPlaces(2, D.ROUND_HALF_EVEN);
}

export function usd(v: Dec | null | undefined): string {
  if (!v) return "0.00";
  return cents(v).toFixed(2);
}

/** Human display: $1,234.56 */
export function fmtUsd(v: Dec | string | null | undefined): string {
  if (v === null || v === undefined) return "n/a";
  const d = typeof v === "string" ? new D(v) : v;
  const neg = d.isNegative();
  const s = cents(d.abs()).toFixed(2);
  const [i, f] = s.split(".");
  const withCommas = (i ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${withCommas}.${f}`;
}

/** Trim trailing zeros for token amounts. */
export function fmtAmount(v: Dec | string, maxDp = 8): string {
  const d = typeof v === "string" ? new D(v) : v;
  if (d.isZero()) return "0";
  const fixed = d.abs().lt(new D(10).pow(-maxDp)) ? d.toSignificantDigits(4).toFixed() : d.toDecimalPlaces(maxDp).toFixed();
  const [i, f] = fixed.split(".");
  const withCommas = (i ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return f ? `${withCommas}.${f.replace(/0+$/, "")}`.replace(/\.$/, "") : withCommas;
}

/** Convert an integer string in base units (e.g. wei) to human units. */
export function fromBaseUnits(raw: string, decimals: number): Dec {
  return new D(raw).div(new D(10).pow(decimals));
}

export function sum(values: Dec[]): Dec {
  return values.reduce((a, b) => a.plus(b), new D(0));
}
