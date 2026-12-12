/**
 * Checks a "bought it on an exchange" answer before it is saved. An answer the engine can't use
 * (a purchase after the sale, a zero or negative cost) must be rejected, never stored as answered.
 */
import { fromZonedTime } from "date-fns-tz";
import { D } from "@/lib/util/decimal";
import { calendarDate, prettyDate } from "@/lib/util/time";

const EARLIEST = "2009-01-03"; // the first Bitcoin block

export type ManualBasisCheck = { ok: true; acquiredAt: Date } | { ok: false; field: "date" | "usd"; message: string };

export function checkManualBasis(input: { date?: string; usd?: string }, saleAt: Date, tz: string, now = new Date()): ManualBasisCheck {
  const date = input.date?.trim() ?? "";
  const usd = input.usd?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
    return { ok: false, field: "date", message: "Enter the purchase date, like 2024-05-01." };
  }
  if (!/^\d+(\.\d+)?$/.test(usd)) return { ok: false, field: "usd", message: "Enter the total you paid in US dollars, like 1200.50. It can't be negative." };
  if (new D(usd).lte(0)) return { ok: false, field: "usd", message: "The total you paid has to be more than $0. If you don't know it, pick \"I don't know\"." };

  const saleDay = calendarDate(saleAt, tz);
  if (date > saleDay) {
    return { ok: false, field: "date", message: `The purchase date has to be on or before the sale on ${prettyDate(saleAt, tz)}. You can't sell something before you buy it.` };
  }
  if (date > calendarDate(now, tz)) return { ok: false, field: "date", message: "The purchase date can't be in the future." };
  if (date < EARLIEST) return { ok: false, field: "date", message: "That date is before crypto existed. Check the year." };

  // Start of that day in the workspace's time zone. A same-day purchase is placed just before the sale.
  let acquiredAt = fromZonedTime(`${date}T00:00:00`, tz);
  if (acquiredAt.getTime() >= saleAt.getTime()) acquiredAt = new Date(saleAt.getTime() - 1);
  return { ok: true, acquiredAt };
}
