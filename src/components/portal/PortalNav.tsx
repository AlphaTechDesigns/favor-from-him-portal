"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const LINKS = [
  { href: "/portal", label: "Dashboard" },
  { href: "/portal/emails", label: "Email automation" },
];

export function PortalNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1" aria-label="Portal">
      {LINKS.map((l) => {
        const active = l.href === "/portal" ? path === "/portal" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "border-b-2 px-3 py-3 text-[15px] transition-colors",
              active ? "border-brand-strong text-ink" : "border-transparent text-grey-text hover:text-ink",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
