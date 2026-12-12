import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/util/cn";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "bg-accent text-white hover:bg-accent-ink",
        secondary: "bg-surface text-ink border border-line hover:bg-bg",
        ghost: "text-ink hover:bg-black/5",
        danger: "bg-bad text-white hover:opacity-90",
      },
      size: { sm: "h-8 px-3", md: "h-10 px-4", lg: "h-12 px-6 text-base" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export function Button({ className, variant, size, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles>) {
  return <button className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)} {...props} />;
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn("h-10 w-full rounded-md border border-line bg-surface px-3 text-sm placeholder:text-muted/70 focus:border-accent focus:outline-none", className)} {...props} />;
});

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("h-10 rounded-md border border-line bg-surface px-3 text-sm focus:border-accent focus:outline-none", className)} {...props} />;
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-sm font-medium text-ink", className)} {...props} />;
}

export function Badge({ className, tone = "neutral", ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "warn" | "bad" }) {
  const tones = { neutral: "bg-black/5 text-ink", accent: "bg-accent-soft text-accent-ink", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" };
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium", tones[tone], className)} {...props} />;
}

export function Notice({ className, tone = "neutral", ...props }: React.HTMLAttributes<HTMLDivElement> & { tone?: "neutral" | "warn" | "bad" | "accent" }) {
  const tones = { neutral: "bg-surface border-line", warn: "bg-warn-soft border-warn/30 text-warn", bad: "bg-bad-soft border-bad/30 text-bad", accent: "bg-accent-soft border-accent/30 text-accent-ink" };
  return <div role="status" className={cn("rounded-md border px-4 py-3 text-sm", tones[tone], className)} {...props} />;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-black/5" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
    </div>
  );
}
