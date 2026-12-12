"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { buttonStyles } from "@/components/ui";
import { cn } from "@/lib/util/cn";

const LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#how", label: "How it works" },
  { href: "/#1099-da", label: "1099-DA" },
  { href: "/#accountants", label: "Accountants" },
  { href: "/#pricing", label: "Pricing" },
];

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className={cn("sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-200", scrolled || open ? "border-b border-line bg-bg/85 backdrop-blur-xl" : "border-b border-transparent")}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5 sm:px-8" aria-label="Main">
        <Link href="/" aria-label="Basis home" onClick={() => setOpen(false)}><Logo /></Link>
        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-sm text-muted transition-colors hover:text-ink">{l.label}</Link>
          ))}
        </div>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Link href="/#waitlist" className={buttonStyles({ variant: "ghost", size: "sm" })}>Join waitlist</Link>
          <Link href="/app?demo=1" className={buttonStyles({ size: "sm" })}>Try the demo</Link>
        </div>
        <button className="ml-auto inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-ink/5 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>
      {open && (
        <div className="border-t border-line px-5 pb-6 pt-2 md:hidden">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block border-b border-line py-3.5 text-[15px] text-ink-2">{l.label}</Link>
          ))}
          <div className="mt-5 grid gap-2">
            <Link href="/app?demo=1" className={buttonStyles({ size: "lg" })}>Try the demo</Link>
            <Link href="/#waitlist" onClick={() => setOpen(false)} className={buttonStyles({ variant: "secondary", size: "lg" })}>Join waitlist</Link>
          </div>
        </div>
      )}
    </header>
  );
}
