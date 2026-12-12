import { createHash } from "node:crypto";

const ADDRESS_RE = /0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44}/g;

export function hashValue(v: string): string {
  return createHash("sha256").update(v).digest("hex").slice(0, 12);
}

/** Replace anything that looks like an address with a short hash so production logs carry no addresses. */
export function scrub(s: string): string {
  return s.replace(ADDRESS_RE, (m) => `addr#${hashValue(m)}`);
}

type Level = "info" | "warn" | "error";

function emit(level: Level, msg: string, data?: Record<string, unknown>) {
  const line = JSON.stringify({ level, msg: scrub(msg), ...(data ? JSON.parse(scrub(JSON.stringify(data))) : {}), t: new Date().toISOString() });
  if (process.env.NODE_ENV === "test") return;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (msg: string, data?: Record<string, unknown>) => emit("info", msg, data),
  warn: (msg: string, data?: Record<string, unknown>) => emit("warn", msg, data),
  error: (msg: string, data?: Record<string, unknown>) => emit("error", msg, data),
};
