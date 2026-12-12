import type { Metadata } from "next";
import "./globals.css";
import { ProgressProvider } from "@/components/ProgressProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "ThreatRamp — 14-Month Return-to-Desk Threat Researcher Accelerator",
  description:
    "Personal $0/month deterministic threat research workbench covering the last 14 months of KEVs, ATT&CK updates, Sigma/YARA labs, infrastructure pivoting, and FSRS spaced repetition.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <ProgressProvider>
          <AppShell>{children}</AppShell>
        </ProgressProvider>
      </body>
    </html>
  );
}
