import type { Metadata } from "next";
import "./globals.css";
import { ProgressProvider } from "@/components/ProgressProvider";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "ThreatRamp: back to the threat desk in 14 days",
  description:
    "A personal catch-up plan for threat researchers returning from time away: what changed in CISA KEV and MITRE ATT&CK, hands-on detection, pivoting and triage practice, and spaced review.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ProgressProvider>
          <AppShell>{children}</AppShell>
        </ProgressProvider>
      </body>
    </html>
  );
}
