"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { cn } from "@/lib/util/cn";

export function WaitlistForm({ night, defaultSegment }: { night?: boolean; defaultSegment?: string }) {
  const [email, setEmail] = useState("");
  const [segment, setSegment] = useState(defaultSegment ?? "");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setState("sending");
    const res = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, segment: segment || null }) });
    if (res.ok) setState("done");
    else {
      setState("idle");
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't add you. Try again.");
    }
  }

  if (state === "done") {
    return (
      <p className={cn("inline-flex items-center gap-2 rounded-lg px-4 py-3 text-[15px] font-medium", night ? "bg-white/10 text-white" : "bg-accent-soft text-accent-ink")} role="status">
        <CheckCircle2 className={cn("h-5 w-5", night ? "text-accent-bright" : "text-accent")} /> You&apos;re on the list.
      </p>
    );
  }

  const field = night ? "h-12 border-white/15 bg-white/[0.06] text-white placeholder:text-white/40 shadow-none hover:border-white/25 focus:border-accent-bright focus:ring-accent-bright/20" : "h-12";
  return (
    <form onSubmit={submit} className="mx-auto flex max-w-xl flex-col gap-2.5 text-left sm:flex-row" noValidate>
      <label className="sr-only" htmlFor="wl-email">Email</label>
      <Input id="wl-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={cn("sm:flex-1", field)} aria-invalid={Boolean(error)} aria-describedby={error ? "wl-err" : undefined} />
      <label className="sr-only" htmlFor="wl-seg">Which describes you?</label>
      <Select id="wl-seg" value={segment} onChange={(e) => setSegment(e.target.value)} className={cn("sm:w-44", field, night && "[&>option]:text-ink")}>
        <option value="">I&apos;m a...</option>
        <option>DeFi user</option>
        <option>Active trader</option>
        <option>Accountant</option>
        <option>Other</option>
      </Select>
      <Button type="submit" size="lg" variant={night ? "light" : "primary"} disabled={state === "sending"}>{state === "sending" ? "Adding..." : "Join the waitlist"}</Button>
      {error && <p id="wl-err" className={cn("text-sm sm:basis-full", night ? "text-[#ff9b8f]" : "text-bad")} role="alert">{error}</p>}
    </form>
  );
}
