import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/server/runs";
import { MotionRoot } from "@/components/motion-root";
import { NavLink } from "@/components/nav-link";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThreatRamp",
  description: "A CTI analyst simulator for practising judgment under uncertainty.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <html lang="en" data-theme={settings.theme} className={settings.funMode ? "fun" : undefined}>
      <body className="flex h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-panel focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="flex h-12 shrink-0 items-center gap-6 border-b border-border bg-panel px-4">
          <Link href="/" className="flex items-center gap-2 font-mono text-[0.95rem] font-semibold tracking-tight">
            <span className="text-accent" aria-hidden>&gt;</span>
            <span>threat<span className="text-accent">ramp</span></span>
          </Link>
          <nav aria-label="Main" className="flex gap-1 font-mono text-xs uppercase tracking-[0.14em] text-muted">
            <NavLink href="/">Home</NavLink>
            <NavLink href="/academy">Academy</NavLink>
            <NavLink href="/library">Scenarios</NavLink>
            <NavLink href="/glossary">Glossary</NavLink>
            <NavLink href="/settings">Settings</NavLink>
          </nav>
          <span className="eyebrow ml-auto hidden sm:inline">CTI analyst sim</span>
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-auto">
          <MotionRoot>{children}</MotionRoot>
        </main>
      </body>
    </html>
  );
}
