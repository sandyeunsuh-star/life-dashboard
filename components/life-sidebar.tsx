"use client";

import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChefHat,
  FlaskConical,
  Heart,
  Home,
  Images,
  LockKeyhole,
  Map,
  Music2,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Scissors,
  Snowflake,
  Sprout,
  Target,
  Tv,
  Waves,
  Wrench,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/app/sign-out-button";

type SidebarItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  matches?: string[];
};

const SIDEBAR_GROUPS: { label: string; items: SidebarItem[] }[] = [
  {
    label: "Daily Rhythm",
    items: [
      { label: "Home", href: "/", icon: Home },
      { label: "Weekly", href: "/weekly", icon: CalendarDays },
      { label: "Tidy Guild", href: "/tidy-guild", icon: CheckCircle2 },
    ],
  },
  {
    label: "Sanctuary & Systems",
    items: [
      { label: "Home Lab", href: "/home-lab", icon: FlaskConical },
      { label: "Kitchen", href: "/kitchen", icon: ChefHat },
      { label: "The Vault", href: "/vault", icon: LockKeyhole },
      { label: "Apothecary", href: "/apothecary", icon: Sprout },
      { label: "Maintenance", href: "/maintenance", icon: Wrench },
      { label: "Inventory", href: "/inventory", icon: Package },
    ],
  },
  {
    label: "Creative & Media",
    items: [
      {
        label: "Creative Room",
        href: "/creative-room",
        icon: Palette,
        matches: ["/designer", "/collections"],
      },
      { label: "Inspo Gallery", href: "/inspo-gallery", icon: Images },
      { label: "WIP Bench", href: "/wip-bench", icon: Scissors },
      { label: "Reading Library", href: "/library", icon: BookOpen },
      { label: "Watch List", href: "/watch-list", icon: Tv },
      { label: "Music Lounge", href: "/music-lounge", icon: Music2 },
    ],
  },
  {
    label: "Journal & Moments",
    items: [
      { label: "Currents", href: "/currents", icon: Waves },
      { label: "Gratitude", href: "/gratitude", icon: Heart },
      { label: "Goals", href: "/goals", icon: Target },
      { label: "Adventures", href: "/adventures", icon: Map },
      { label: "December Magic", href: "/december-magic", icon: Snowflake },
    ],
  },
];

function isActiveRoute(pathname: string, item: SidebarItem) {
  return [item.href, ...(item.matches ?? [])].some(
    (route) =>
      pathname === route ||
      (route !== "/" && pathname.startsWith(`${route}/`)),
  );
}

function SidebarContents({
  collapsed,
  onToggleCollapsed,
  onClose,
  mobile = false,
}: {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  onClose?: () => void;
  mobile?: boolean;
}) {
  const pathname = usePathname() ?? "/";

  return (
    <>
      <div
        className={`flex h-14 shrink-0 items-center border-b border-zinc-200 ${
          collapsed ? "justify-center px-1" : "justify-between px-3"
        }`}
      >
        {!collapsed ? (
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Navigation
          </span>
        ) : null}
        {mobile ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-9 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close navigation menu"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="inline-flex size-9 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      <nav
        className="flex-1 overflow-y-auto py-3"
        aria-label="All sections"
      >
        {SIDEBAR_GROUPS.map((group) => (
          <section key={group.label} className="mb-4 last:mb-0">
            {!collapsed ? (
              <h2 className="mb-1 px-4 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                {group.label}
              </h2>
            ) : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActiveRoute(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={[
                        "mx-1.5 flex h-10 items-center rounded-lg text-sm transition",
                        collapsed
                          ? "justify-center px-0"
                          : "gap-3 px-2.5",
                        active
                          ? "bg-zinc-900 font-medium text-white"
                          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
                      ].join(" ")}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {!collapsed ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
      {mobile ? (
        <footer className="shrink-0 border-t border-zinc-200 p-3">
          <SignOutButton />
        </footer>
      ) : null}
    </>
  );
}

export function LifeSidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  return (
    <>
      <aside
        className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-zinc-200 bg-white transition-[width] duration-200 md:flex ${
          collapsed ? "w-14" : "w-56"
        }`}
        aria-label="Life navigation"
      >
        <SidebarContents
          collapsed={collapsed}
          onToggleCollapsed={onToggleCollapsed}
        />
      </aside>
      <div
        className={`fixed inset-0 z-50 md:hidden ${
          mobileOpen ? "" : "pointer-events-none"
        }`}
        aria-hidden={!mobileOpen}
      >
        <button
          type="button"
          tabIndex={mobileOpen ? 0 : -1}
          onClick={onCloseMobile}
          className={`absolute inset-0 bg-zinc-900/20 transition-opacity duration-200 ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          aria-label="Close navigation menu"
        />
        <aside
          id="life-sidebar-mobile"
          inert={!mobileOpen}
          className={`absolute inset-y-0 left-0 flex w-56 flex-col border-r border-zinc-200 bg-white shadow-xl transition-transform duration-200 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          aria-label="Life navigation"
        >
          <SidebarContents
            collapsed={false}
            onClose={onCloseMobile}
            mobile
          />
        </aside>
      </div>
    </>
  );
}
