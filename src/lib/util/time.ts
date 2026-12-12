import { formatInTimeZone } from "date-fns-tz";

export function hourBucket(d: Date): Date {
  const t = new Date(d.getTime());
  t.setUTCMinutes(0, 0, 0);
  return t;
}

export function toUnix(d: Date): number {
  return Math.floor(d.getTime() / 1000);
}

/** Calendar date string (yyyy-MM-dd) in the given time zone. */
export function calendarDate(d: Date, tz: string): string {
  return formatInTimeZone(d, tz, "yyyy-MM-dd");
}

/** Report date format used in Form 8949 (MM/dd/yyyy). */
export function reportDate(d: Date, tz: string): string {
  return formatInTimeZone(d, tz, "MM/dd/yyyy");
}

export function prettyDate(d: Date, tz = "UTC"): string {
  return formatInTimeZone(d, tz, "d MMM yyyy");
}

export function yearOf(d: Date, tz: string): number {
  return Number(formatInTimeZone(d, tz, "yyyy"));
}

/**
 * The tax year people are working on right now. From January through October that's last year (filing season,
 * then extensions to mid-October). From November on, people start on the year that's ending.
 */
export function activeTaxYear(now = new Date()): number {
  return now.getUTCMonth() >= 10 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

export function previousYear(now = new Date()): number {
  return now.getUTCFullYear() - 1;
}
