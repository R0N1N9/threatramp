import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThreatRamp",
  description: "A CTI analyst simulator for practising judgment under uncertainty.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-panel focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="flex h-12 shrink-0 items-center gap-6 border-b border-border bg-panel px-4">
          <Link href="/" className="font-semibold tracking-tight">ThreatRamp</Link>
          <nav aria-label="Main" className="flex gap-4 text-sm text-muted">
            <Link href="/" className="hover:text-text">Home</Link>
            <Link href="/library" className="hover:text-text">Scenario library</Link>
          </nav>
        </header>
        <main id="main" className="min-h-0 flex-1">{children}</main>
      </body>
    </html>
  );
}
