import { APP_NAME } from "@/config/app";
import { cn } from "@/lib/util/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-6 w-6", className)} aria-hidden="true">
      <rect width="24" height="24" rx="6.5" fill="currentColor" />
      <path d="M6.5 16.75h11M6.5 12h7.5M6.5 7.25h4" stroke="var(--logo-ink, white)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, tone = "ink" }: { className?: string; tone?: "ink" | "white" }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight", tone === "white" ? "text-white" : "text-ink", className)}>
      <LogoMark className={tone === "white" ? "text-white [--logo-ink:var(--color-night)]" : "text-ink"} />
      {APP_NAME}
    </span>
  );
}
