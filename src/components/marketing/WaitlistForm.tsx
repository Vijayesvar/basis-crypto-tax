"use client";
import { useState } from "react";
import { Button, Input, Select } from "@/components/ui";

export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [segment, setSegment] = useState("");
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

  if (state === "done") return <p className="rounded-md bg-accent-soft px-4 py-3 text-accent-ink" role="status">You&apos;re on the list.</p>;

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row" noValidate>
      <label className="sr-only" htmlFor="wl-email">Email</label>
      <Input id="wl-email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="sm:flex-1" aria-invalid={Boolean(error)} />
      <label className="sr-only" htmlFor="wl-seg">Which describes you?</label>
      <Select id="wl-seg" value={segment} onChange={(e) => setSegment(e.target.value)} className="sm:w-48">
        <option value="">Which describes you?</option>
        <option>DeFi user</option>
        <option>Active trader</option>
        <option>Accountant</option>
        <option>Other</option>
      </Select>
      <Button type="submit" disabled={state === "sending"}>{state === "sending" ? "Adding..." : "Join the waitlist"}</Button>
      {error && <p className="text-sm text-bad sm:basis-full" role="alert">{error}</p>}
    </form>
  );
}
