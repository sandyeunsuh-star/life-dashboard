"use client";

import { Pin, Plus } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import {
  flattenSidebarItems,
  getSidebarItemByHref,
  isPinnableHref,
} from "@/lib/navigation/sidebar-nav";
import { usePinnedNav } from "@/lib/navigation/use-pinned-nav";

const MENU_Z = 100;
const BACKDROP_Z = 90;

export function PinnedNavPicker() {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<CSSProperties | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { pinned, togglePin } = usePinnedNav();

  const unpinned = useMemo(() => {
    const pinnedSet = new Set(pinned);
    return flattenSidebarItems().filter(
      (item) => isPinnableHref(item.href) && !pinnedSet.has(item.href),
    );
  }, [pinned]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return;
    }
    if (!triggerRef.current) return;

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const menuWidth = 224;
      const padding = 8;
      let left = rect.left;
      if (left + menuWidth > window.innerWidth - padding) {
        left = Math.max(padding, window.innerWidth - menuWidth - padding);
      }
      setMenuPosition({
        position: "fixed",
        top: rect.bottom + 4,
        left,
        width: menuWidth,
        zIndex: MENU_Z,
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const menu =
    open && menuPosition
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 cursor-default bg-transparent"
              style={{ zIndex: BACKDROP_Z }}
              aria-label="Close pin picker"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-label="Pin pages to top bar"
              style={menuPosition}
              className="max-h-64 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg"
            >
              {unpinned.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-zinc-500">
                  Every page is pinned or in the default bar.
                </p>
              ) : (
                unpinned.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        togglePin(item.href);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                    >
                      <Icon className="size-4 shrink-0 text-zinc-500" />
                      <span className="min-w-0 truncate">{item.label}</span>
                      <Pin className="ml-auto size-3.5 text-zinc-400" />
                    </button>
                  );
                })
              )}
              {pinned.length > 0 ? (
                <div className="mt-1 border-t border-zinc-100 pt-1">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                    Pinned
                  </p>
                  {pinned.map((href) => {
                    const item = getSidebarItemByHref(href);
                    if (!item) return null;
                    const Icon = item.icon;
                    return (
                      <button
                        key={href}
                        type="button"
                        onClick={() => togglePin(href)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-50"
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="min-w-0 truncate">{item.label}</span>
                        <Pin
                          className="ml-auto size-3.5 fill-amber-400 text-amber-500"
                          aria-hidden
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`relative inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 md:text-sm ${
          open ? "z-[101] bg-zinc-100 text-zinc-800" : ""
        }`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Pin a page to the top bar"
      >
        <Plus className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Pin</span>
      </button>
      {menu}
    </div>
  );
}

export function TopNavPinnedLinks({
  pathname,
  navLinkClass,
}: {
  pathname: string;
  navLinkClass: (active: boolean) => string;
}) {
  const { pinned } = usePinnedNav();

  return (
    <>
      {pinned.map((href) => {
        const item = getSidebarItemByHref(href);
        if (!item) return null;
        const active = [item.href, ...(item.matches ?? [])].some(
          (route) =>
            pathname === route ||
            (route !== "/" && pathname.startsWith(`${route}/`)),
        );
        return (
          <Link
            key={href}
            href={href}
            className={navLinkClass(active)}
            title={item.label}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}