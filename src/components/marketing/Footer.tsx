import Link from "next/link";
import { APP_NAME } from "@/config/app";

export function Footer() {
  return (
    <footer className="border-t border-line py-8 text-sm text-muted">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4">
        <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        <Link href="/terms" className="hover:text-ink">Terms</Link>
        <span>Not tax advice.</span>
        <span className="ml-auto">&copy; {new Date().getFullYear()} {APP_NAME}</span>
      </div>
    </footer>
  );
}
