"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

  const homeActive = pathname === "/";
  const weeklyActive =
    pathname === "/weekly" || pathname.startsWith("/weekly/");
  const tidyActive =
    pathname === "/tidy-guild" || pathname.startsWith("/tidy-guild/");
  const vaultActive = pathname === "/vault" || pathname.startsWith("/vault/");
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
  const musicLoungeActive =
    pathname === "/music-lounge" || pathname.startsWith("/music-lounge/");
  const apothecaryActive =
    pathname === "/apothecary" || pathname.startsWith("/apothecary/");
  const decemberMagicActive =
    pathname === "/december-magic" || pathname.startsWith("/december-magic/");

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="shrink-0 text-sm font-bold tracking-tight text-zinc-900"
          >
            LIFE
          </Link>
          <nav
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap pb-1"
            aria-label="Primary"
          >
            <Link href="/" className={`${navLinkClass(homeActive)} shrink-0`}>
              Home
            </Link>
            <Link href="/weekly" className={`${navLinkClass(weeklyActive)} shrink-0`}>
              Weekly
            </Link>
            <Link href="/tidy-guild" className={`${navLinkClass(tidyActive)} shrink-0`}>
              Tidy Guild
            </Link>
            <Link href="/home-lab" className={`${navLinkClass(homeLabActive)} shrink-0`}>
              Home Lab
            </Link>
            <Link href="/vault" className={`${navLinkClass(vaultActive)} shrink-0`}>
              The Vault
            </Link>
            <Link href="/creative-room" className={`${navLinkClass(designerActive)} shrink-0`}>
              Creative Room
            </Link>
            <Link href="/currents" className={`${navLinkClass(currentsActive)} shrink-0`}>
              Currents
            </Link>
            <Link
              href="/gratitude"
              className={`${navLinkClass(gratitudeActive)} shrink-0`}
            >
              Gratitude
            </Link>
            <Link
              href="/adventures"
              className={`${navLinkClass(adventuresActive)} shrink-0`}
            >
              Adventures
            </Link>
            <Link
              href="/music-lounge"
              className={`${navLinkClass(musicLoungeActive)} shrink-0`}
            >
              Music Lounge
            </Link>
            <Link
              href="/apothecary"
              className={`${navLinkClass(apothecaryActive)} shrink-0`}
            >
              Apothecary
            </Link>
            <Link
              href="/december-magic"
              className={`${navLinkClass(decemberMagicActive)} shrink-0`}
            >
              December Magic
            </Link>
          </nav>
        </div>
        <div className="shrink-0">
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}