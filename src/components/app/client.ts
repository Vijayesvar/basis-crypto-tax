"use client";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: json !== undefined ? { "content-type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Please try again.", res.status);
  return data;
}

export const RUNNING = ["fetching", "normalizing", "pricing", "classifying", "computing"] as const;
export const isRunning = (s: string) => (RUNNING as readonly string[]).includes(s);

export const STATUS_TEXT: Record<string, string> = {
  created: "Not started",
  fetching: "Reading your wallets",
  normalizing: "Organizing transactions",
  pricing: "Looking up prices",
  classifying: "Classifying transactions",
  awaiting_answers: "Waiting for your answers",
  computing: "Calculating gains and income",
  ready_for_review: "Ready for review",
  approved: "Approved",
  error: "Stopped with an error",
};

export function usd(v: string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  const neg = v.startsWith("-");
  const [i, f = "00"] = (neg ? v.slice(1) : v).split(".");
  return `${neg ? "-" : ""}$${i!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${f.padEnd(2, "0").slice(0, 2)}`;
}
