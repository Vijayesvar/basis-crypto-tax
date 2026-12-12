import { calendarDate } from "@/lib/util/time";

/**
 * Long-term if the disposal calendar date is after the one-year anniversary of the
 * acquisition calendar date (held more than one year), compared in the given time zone.
 */
export function holdingTerm(acquiredAt: Date, disposedAt: Date, tz: string): "short" | "long" {
  const acq = calendarDate(acquiredAt, tz);
  const disp = calendarDate(disposedAt, tz);
  const [y, m, d] = acq.split("-");
  let anniversary = `${Number(y) + 1}-${m}-${d}`;
  // A Feb 29 acquisition has its anniversary on Feb 28 of the next year.
  if (m === "02" && d === "29") anniversary = `${Number(y) + 1}-02-28`;
  return disp > anniversary ? "long" : "short";
}
