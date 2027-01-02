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
  MapPin,
  Music2,
  Package,
  Palette,
  Pencil,
  Scissors,
  Snowflake,
  Sparkles,
  Sprout,
  Star,
  Target,
  Tv,
  Waves,
  Wrench,
  BookHeart,
  MessagesSquare,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { TIDY_GUILD_DISPLAY_NAME } from "@/lib/navigation/display-labels";

export type SidebarItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  matches?: string[];
};

export const TOP_NAV_FIXED_HREFS = ["/", "/weekly", "/tidy-guild"] as const;

export const SIDEBAR_GROUPS: { label: string; items: SidebarItem[] }[] = [
  {
    label: "Daily Rhythm",
    items: [
      { label: "Home", href: "/", icon: Home },
      { label: "Weekly", href: "/weekly", icon: CalendarDays },
      {
        label: TIDY_GUILD_DISPLAY_NAME,
        href: "/tidy-guild",
        icon: CheckCircle2,
      },
    ],
  },
  {
    label: "Sanctuary & Systems",
    items: [
      { label: "Home Lab", href: "/home-lab", icon: FlaskConical },
      { label: "Kitchen", href: "/kitchen", icon: ChefHat },
      { label: "Finances", href: "/vault", icon: LockKeyhole },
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
      { label: "Elsewhere, Here", href: "/elsewhere-here", icon: MapPin },
      { label: "Highlights", href: "/highlights", icon: Sparkles },
      { label: "Good Things", href: "/good-things", icon: Star },
      { label: "Feed", href: "/feed", icon: MessagesSquare },
      { label: "Memories", href: "/memories", icon: BookHeart },
      { label: "Little Artifacts", href: "/little-artifacts", icon: Pencil },
    ],
  },
];

const PINNABLE_SUBPAGES: SidebarItem[] = [
  {
    label: "Temp Blanket",
    href: "/creative-room/temperature-blanket-2027",
    icon: Palette,
  },
];

export function flattenSidebarItems(): SidebarItem[] {
  return [
    ...SIDEBAR_GROUPS.flatMap((group) => group.items),
    ...PINNABLE_SUBPAGES,
  ];
}

/** Canonical path for sidebar / pin storage (no query, hash, or trailing slash). */
export function normalizeNavHref(href: string): string {
  const trimmed = href.trim();
  if (!trimmed) return "/";
  const pathOnly = trimmed.split("?")[0]!.split("#")[0]!;
  if (pathOnly === "/") return "/";
  return pathOnly.replace(/\/+$/, "") || "/";
}

export function getSidebarItemByHref(href: string): SidebarItem | undefined {
  const normalized = normalizeNavHref(href);
  return flattenSidebarItems().find((item) => item.href === normalized);
}

export function isActiveRoute(pathname: string, item: SidebarItem) {
  return [item.href, ...(item.matches ?? [])].some(
    (route) =>
      pathname === route ||
      (route !== "/" && pathname.startsWith(`${route}/`)),
  );
}

export function isPinnableHref(href: string) {
  return !TOP_NAV_FIXED_HREFS.includes(
    href as (typeof TOP_NAV_FIXED_HREFS)[number],
  );
}

export function normalizePinnedNavHrefs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const href = normalizeNavHref(entry);
    if (!href || !isPinnableHref(href) || seen.has(href)) continue;
    if (!getSidebarItemByHref(href)) continue;
    seen.add(href);
    result.push(href);
  }
  return result;
}