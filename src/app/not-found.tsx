import Link from "next/link";
import { Logo } from "@/components/Logo";
import { buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <Logo />
      <p className="mt-12 font-mono text-sm text-faint">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.02em]">Page not found</h1>
      <p className="mt-3 max-w-sm text-muted">If you were opening a workspace, use your private link.</p>
      <Link href="/" className={buttonStyles({ className: "mt-8" })}>Go home</Link>
    </main>
  );
}
