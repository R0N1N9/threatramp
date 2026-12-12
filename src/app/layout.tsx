import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/server/runs";
import { MotionRoot } from "@/components/motion-root";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThreatRamp",
  description: "A CTI analyst simulator for practising judgment under uncertainty.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <html lang="en" className={settings.funMode ? "fun" : undefined}>
      <body className="flex h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-panel focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="flex h-12 shrink-0 items-center gap-6 border-b border-border bg-panel px-4">
          <Link href="/" className="font-semibold tracking-tight">
            Threat<span className="text-accent">Ramp</span>
          </Link>
          <nav aria-label="Main" className="flex gap-4 text-sm text-muted">
            <Link href="/" className="hover:text-text">Home</Link>
            <Link href="/academy" className="hover:text-text">Academy</Link>
            <Link href="/library" className="hover:text-text">Scenarios</Link>
            <Link href="/settings" className="hover:text-text">Settings</Link>
          </nav>
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-auto">
          <MotionRoot>{children}</MotionRoot>
        </main>
      </body>
    </html>
  );
}
