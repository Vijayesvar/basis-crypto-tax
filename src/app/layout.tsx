import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME, TAGLINE } from "@/config/app";

export const metadata: Metadata = {
  title: `${APP_NAME}: crypto taxes, reconciled`,
  description: TAGLINE,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg">{children}</body>
    </html>
  );
}
