"use client";

import clsx from "clsx";
import { BriefcaseBusiness, FileUser, Radar, RefreshCcw, Send, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Overview", icon: Radar },
  { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
  { href: "/applications", label: "Applications", icon: Send },
  { href: "/cv", label: "My CV", icon: FileUser },
  { href: "/sync", label: "Sync status", icon: RefreshCcw },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

/** Pure navigation list; `pathname` null renders it without an active item (prerendered shell). */
export function NavList({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname != null && (href === "/" ? pathname === "/" : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
              active
                ? "bg-white/[0.1] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : "text-fog hover:bg-white/[0.05] hover:text-ink",
            )}
          >
            <Icon className={clsx("size-4", active ? "text-fit-hi" : "text-dim")} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavLinks() {
  return <NavList pathname={usePathname()} />;
}
