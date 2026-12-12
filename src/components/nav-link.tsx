"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Header link that marks the current section (aria-current) for sighted and screen-reader users. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("border-b-2 px-2 py-3.5 transition-colors hover:text-text", active ? "border-accent text-text" : "border-transparent")}
    >
      {children}
    </Link>
  );
}
