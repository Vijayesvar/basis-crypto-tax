import { sleep } from "@/lib/util/sleep";

/** Token bucket limiter: `rps` requests per second, shared per provider. */
export class RateLimiter {
  private tokens: number;
  private last = Date.now();
  constructor(private rps: number) {
    this.tokens = rps;
  }
  async take(): Promise<void> {
    for (;;) {
      const now = Date.now();
      this.tokens = Math.min(this.rps, this.tokens + ((now - this.last) / 1000) * this.rps);
      this.last = now;
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      await sleep(Math.ceil(((1 - this.tokens) / this.rps) * 1000));
    }
  }
}

export class ProviderError extends Error {
  constructor(message: string, public retryable: boolean) {
    super(message);
  }
}

/** Fetch JSON with retries and exponential backoff on rate limits and 5xx, bounded by `deadline`. */
export async function fetchJson<T>(url: string, init: RequestInit & { limiter?: RateLimiter; deadline?: number; isRateLimited?: (body: unknown) => boolean } = {}): Promise<T> {
  const deadline = init.deadline ?? Date.now() + 10000;
  let delay = 500;
  for (let attempt = 0; ; attempt++) {
    await init.limiter?.take();
    let retryable = false;
    let message = "";
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())) });
      if (res.ok) {
        const body = (await res.json()) as T;
        if (init.isRateLimited?.(body)) {
          retryable = true;
          message = "rate limited";
        } else {
          return body;
        }
      } else {
        retryable = res.status === 429 || res.status >= 500;
        message = `HTTP ${res.status}`;
      }
    } catch (e) {
      retryable = true;
      message = e instanceof Error ? e.message : "network error";
    }
    if (!retryable || attempt >= 5 || Date.now() + delay > deadline) throw new ProviderError(message, retryable);
    await sleep(delay);
    delay *= 2;
  }
}
