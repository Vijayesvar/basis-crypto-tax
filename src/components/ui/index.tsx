import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/util/cn";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap select-none",
  {
    variants: {
      variant: {
        primary: "bg-ink text-white shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_1px_2px_rgb(11_13_18/0.2)] hover:bg-ink-2",
        accent: "bg-accent text-white shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(11_13_18/0.2)] hover:bg-accent-ink",
        secondary: "bg-surface text-ink border border-line-strong shadow-card hover:bg-subtle hover:border-faint/50",
        ghost: "text-ink-2 hover:bg-ink/5 hover:text-ink",
        danger: "bg-bad text-white hover:opacity-90",
        light: "bg-white text-ink hover:bg-white/90 shadow-[0_1px_2px_rgb(0_0_0/0.2)]",
        "ghost-night": "text-white/80 border border-white/15 hover:bg-white/5 hover:text-white",
      },
      size: { sm: "h-9 px-3.5", md: "h-10 px-4", lg: "h-12 px-6 text-[15px]" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export function Button({ className, variant, size, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles>) {
  return <button className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-line bg-surface shadow-card", className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-4 border-b border-line px-6 py-4", className)}>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn("h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm shadow-card transition-colors placeholder:text-faint hover:border-faint/60 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/10", className)} {...props} />;
});

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("h-10 rounded-lg border border-line-strong bg-surface px-3 pr-8 text-sm shadow-card transition-colors hover:border-faint/60 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/10", className)} {...props} />;
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[13px] font-medium text-ink-2", className)} {...props} />;
}

export function Badge({ className, tone = "neutral", dot, children, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "warn" | "bad"; dot?: boolean }) {
  const tones = {
    neutral: "bg-subtle text-ink-2 ring-line",
    accent: "bg-accent-soft text-accent-ink ring-accent/15",
    warn: "bg-warn-soft text-warn ring-warn/15",
    bad: "bg-bad-soft text-bad ring-bad/15",
  };
  const dots = { neutral: "bg-faint", accent: "bg-accent", warn: "bg-[#d98b06]", bad: "bg-bad" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone], className)} {...props}>
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dots[tone])} />}
      {children}
    </span>
  );
}

export function Notice({ className, tone = "neutral", ...props }: React.HTMLAttributes<HTMLDivElement> & { tone?: "neutral" | "warn" | "bad" | "accent" }) {
  const tones = { neutral: "bg-surface border-line text-ink-2", warn: "bg-warn-soft border-warn/20 text-warn", bad: "bg-bad-soft border-bad/20 text-bad", accent: "bg-accent-soft border-accent/20 text-accent-ink" };
  return <div role="status" className={cn("rounded-lg border px-4 py-3 text-sm", tones[tone], className)} {...props} />;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.06]" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-ink/[0.06]", className)} />;
}

export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("font-mono text-xs font-medium uppercase tracking-[0.14em] text-accent", className)} {...props} />;
}
