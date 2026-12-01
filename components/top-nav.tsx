"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";

import { SignOutButton } from "@/app/sign-out-button";

function navLinkClass(active: boolean) {
  return [
    "rounded-lg px-3 py-1.5 text-sm font-medium transition",
    active
      ? "bg-zinc-900 text-white"
      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
  ].join(" ");
}

export function TopNav() {
  const pathname = usePathname() ?? "/";

  const weeklyActive = pathname === "/";
  const tidyActive =
    pathname === "/tidy-guild" || pathname.startsWith("/tidy-guild/");
  const moneyJarActive =
    pathname === "/vault" ||
    pathname.startsWith("/vault/") ||
    pathname === "/money-jar" ||
    pathname.startsWith("/money-jar/");
  const designerActive =
    pathname === "/creative-room" ||
    pathname.startsWith("/creative-room/") ||
    pathname === "/designer" ||
    pathname.startsWith("/designer/") ||
    pathname.startsWith("/collections/");
  const currentsActive =
    pathname === "/currents" || pathname.startsWith("/currents/");
  const homeLabActive =
    pathname === "/home-lab" || pathname.startsWith("/home-lab/");
  const gratitudeActive =
    pathname === "/gratitude" || pathname.startsWith("/gratitude/");
  const adventuresActive =
    pathname === "/adventures" || pathname.startsWith("/adventures/");
  const goalsActive = pathname === "/goals" || pathname.startsWith("/goals/");
  const libraryActive =
    pathname === "/library" || pathname.startsWith("/library/");
  const decemberMagicActive =
    pathname === "/december-magic" || pathname.startsWith("/december-magic/");

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
        <div className="flex min-w-0 items-center gap-6">
          <Link
            href="/"
            className="shrink-0 text-sm font-bold tracking-tight text-zinc-900"
          >
            LIFE
          </Link>
          <nav
            className="flex min-w-0 items-center gap-1 overflow-x-auto"
            aria-label="Primary"
          >
            <Link href="/" className={navLinkClass(weeklyActive)}>
              Weekly
            </Link>
            <Link href="/tidy-guild" className={navLinkClass(tidyActive)}>
              Tidy Guild
            </Link>
            <Link href="/home-lab" className={navLinkClass(homeLabActive)}>
              Home Lab
            </Link>
            <Link
              href="/money-jar/ledger"
              className={navLinkClass(moneyJarActive)}
            >
              Money Jar
            </Link>
            <Link href="/creative-room" className={navLinkClass(designerActive)}>
              Creative Room
            </Link>
            <Link href="/currents" className={navLinkClass(currentsActive)}>
              Currents
            </Link>
            <Link
              href="/gratitude"
              className={navLinkClass(gratitudeActive)}
            >
              Gratitude
            </Link>
            <Link
              href="/december-magic"
              className={navLinkClass(decemberMagicActive)}
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="size-3.5" aria-hidden />
                December Magic
              </span>
            </Link>
            <Link
              href="/adventures"
              className={navLinkClass(adventuresActive)}
            >
              Adventures
            </Link>
            <Link href="/goals" className={navLinkClass(goalsActive)}>
              Goals
            </Link>
            <Link href="/library" className={navLinkClass(libraryActive)}>
              The Library
            </Link>
          </nav>
        </div>
        <SignOutButton />
      </div>
    </header>
  );
}