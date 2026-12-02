"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/app/sign-out-button";

function navLinkClass(active: boolean) {
  return [
    "rounded-lg px-3 py-2 text-sm font-medium transition",
    active
      ? "bg-zinc-900 text-white"
      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
  ].join(" ");
}

export function TopNav({
  menuOpen,
  onOpenMenu,
}: {
  menuOpen: boolean;
  onOpenMenu: () => void;
}) {
  const pathname = usePathname() ?? "/";
  const homeActive = pathname === "/";
  const weeklyActive =
    pathname === "/weekly" || pathname.startsWith("/weekly/");
  const tidyActive =
    pathname === "/tidy-guild" || pathname.startsWith("/tidy-guild/");

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white">
      <div className="flex h-16 w-full items-center gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="shrink-0 text-sm font-bold tracking-tight text-zinc-900"
        >
          LIFE
        </Link>
        <nav
          className="hidden flex-1 items-center gap-1 sm:flex"
          aria-label="Daily navigation"
        >
          <Link href="/" className={navLinkClass(homeActive)}>
            Home
          </Link>
          <Link href="/weekly" className={navLinkClass(weeklyActive)}>
            Weekly
          </Link>
          <Link href="/tidy-guild" className={navLinkClass(tidyActive)}>
            Tidy Guild
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex size-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 md:hidden"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="life-sidebar-mobile"
          >
            <Menu className="size-4" aria-hidden="true" />
          </button>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
