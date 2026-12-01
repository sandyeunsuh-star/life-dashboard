"use client";

import Link from "next/link";

type CreativeRoomWorkspaceTab =
  | "projects"
  | "temperature-blanket"
  | "natural-dye";

function tabClass(active: boolean) {
  return [
    "rounded-full px-3 py-1 text-xs font-medium transition",
    active
      ? "bg-zinc-900 text-white"
      : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900",
  ].join(" ");
}

export function CreativeRoomWorkspaceTabs({
  active,
}: {
  active: CreativeRoomWorkspaceTab;
}) {
  return (
    <nav
      aria-label="Creative Room workspaces"
      className="mb-6 flex flex-wrap items-center gap-2"
    >
      <Link
        href="/creative-room"
        aria-current={active === "projects" ? "page" : undefined}
        className={tabClass(active === "projects")}
      >
        Projects / Studio
      </Link>
      <Link
        href="/creative-room/temperature-blanket-2027"
        aria-current={active === "temperature-blanket" ? "page" : undefined}
        className={tabClass(active === "temperature-blanket")}
      >
        Temperature Blanket 2027
      </Link>
      <Link
        href="/creative-room/natural-dye-studio"
        aria-current={active === "natural-dye" ? "page" : undefined}
        className={tabClass(active === "natural-dye")}
      >
        Natural Dye Studio
      </Link>
    </nav>
  );
}
