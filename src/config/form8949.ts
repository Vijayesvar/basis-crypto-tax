/**
 * Form 8949 box mapping for digital assets.
 * Source: Instructions for Form 8949 (2025), https://www.irs.gov/instructions/i8949
 *  - Boxes G/H/I (short-term) and J/K/L (long-term) are for digital asset transactions.
 *  - "Do not use box C to report digital asset transactions. Use box I." (same for F -> L)
 *  - A/D note: 1099-DA with basis reported -> G/J; basis not reported -> H/K; not reported on any 1099-DA/1099-B -> I/L.
 * On-chain activity defaults to "not reported on a 1099" (I / L). Check the current instructions for the right box.
 */
export type Reporting1099 = "basis_reported" | "basis_not_reported" | "not_reported";

export const FORM_8949_BOXES: Record<"short" | "long", Record<Reporting1099, string>> = {
  short: { basis_reported: "G", basis_not_reported: "H", not_reported: "I" },
  long: { basis_reported: "J", basis_not_reported: "K", not_reported: "L" },
};

export const DEFAULT_REPORTING: Reporting1099 = "not_reported";

export function boxFor(term: "short" | "long", reporting: Reporting1099 = DEFAULT_REPORTING): string {
  return FORM_8949_BOXES[term][reporting];
}

export const FORM_8949_NOTE = "Check the current Form 8949 instructions for the right box.";
export const FORM_8949_SOURCE = "https://www.irs.gov/instructions/i8949";
