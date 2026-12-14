"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/app/sign-out-button";
import {
  PinnedNavPicker,
  TopNavPinnedLinks,
} from "@/components/pinned-nav-picker";
import { TIDY_GUILD_DISPLAY_NAME } from "@/lib/navigation/display-labels";

function navLinkClass(active: boolean) {
  return [
    "whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium transition md:px-3 md:text-sm",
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
    <header className="sticky top-0 z-50 border-b border-zinc-200 bg-white">
      <div className="flex h-14 w-full items-center justify-between gap-2 px-3 md:h-16 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <button
            type="button"
            onClick={onOpenMenu}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 md:hidden"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="life-sidebar-mobile"
          >
            <Menu className="size-4" aria-hidden="true" />
          </button>
          <Link
            href="/"
            className="shrink-0 px-1 text-sm font-bold tracking-tight text-zinc-900"
          >
            LIFE
          </Link>
          <nav
            className="flex min-w-0 flex-1 items-center gap-0.5 md:gap-1"
            aria-label="Daily navigation"
          >
            <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto md:gap-1">
              <Link href="/" className={navLinkClass(homeActive)}>
                Home
              </Link>
              <Link href="/weekly" className={navLinkClass(weeklyActive)}>
                Weekly
              </Link>
              <Link href="/tidy-guild" className={navLinkClass(tidyActive)}>
                {TIDY_GUILD_DISPLAY_NAME}
              </Link>
              <TopNavPinnedLinks
                pathname={pathname}
                navLinkClass={navLinkClass}
              />
            </div>
            <PinnedNavPicker />
          </nav>
        </div>
        <div className="hidden shrink-0 items-center gap-2 md:inline-flex">
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}