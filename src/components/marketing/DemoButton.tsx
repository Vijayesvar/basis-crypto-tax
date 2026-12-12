"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui";

/** Starts the demo with one POST and lands straight in the workspace. Works without JavaScript. */
export function DemoButton({ className, size = "lg", arrow = true, label = "Try the demo", variant }: {
  className?: string; size?: "sm" | "md" | "lg"; arrow?: boolean; label?: string; variant?: "link";
}) {
  const [busy, setBusy] = useState(false);
  return (
    <form action="/api/demo" method="post" onSubmit={() => setBusy(true)} className={variant === "link" ? "inline" : "contents"}>
      <button type="submit" disabled={busy} aria-busy={busy}
        className={variant === "link" ? className : buttonStyles({ size, className })}>
        {busy ? "Opening the demo..." : label}{arrow && !busy && variant !== "link" && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  );
}
