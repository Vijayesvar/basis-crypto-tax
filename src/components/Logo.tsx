import { APP_NAME } from "@/config/app";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" fill="var(--color-accent)" />
        <path d="M7 16.5h10M7 12h7M7 7.5h4" stroke="white" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {APP_NAME}
    </span>
  );
}
