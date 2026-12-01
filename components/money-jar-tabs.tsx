"use client";

import Link from "next/link";

type MoneyJarTab = "vault" | "ledger";

function tabClass(active: boolean) {
  return [
    "rounded-full px-3 py-1 text-xs font-medium transition",
    active
      ? "bg-zinc-900 text-white"
      : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900",
  ].join(" ");
}

export function MoneyJarTabs({ active }: { active: MoneyJarTab }) {
  return (
    <nav
      aria-label="Money Jar sections"
      className="mb-6 flex flex-wrap items-center gap-2"
    >
      <Link
        href="/money-jar/ledger"
        aria-current={active === "ledger" ? "page" : undefined}
        className={tabClass(active === "ledger")}
      >
        The Ledger
      </Link>
      <Link
        href="/money-jar/vault"
        aria-current={active === "vault" ? "page" : undefined}
        className={tabClass(active === "vault")}
      >
        The Vault
      </Link>
    </nav>
  );
}
