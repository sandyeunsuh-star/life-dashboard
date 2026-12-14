"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  getUserSettings,
  updatePinnedNavHrefs,
} from "@/lib/supabase/queries/user-settings";
import {
  getSidebarItemByHref,
  isPinnableHref,
  normalizeNavHref,
  normalizePinnedNavHrefs,
} from "@/lib/navigation/sidebar-nav";

const STORAGE_KEY = "life-pinned-nav-hrefs";

function pinnedArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function readPinnedFromStorage(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return normalizePinnedNavHrefs(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writePinnedToStorage(hrefs: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hrefs));
}

type PinnedNavContextValue = {
  pinned: string[];
  togglePin: (href: string) => void;
  isPinned: (href: string) => boolean;
  setPinned: (hrefs: string[]) => void;
};

const PinnedNavContext = createContext<PinnedNavContextValue | null>(null);

export function PinnedNavProvider({ children }: { children: ReactNode }) {
  const [pinned, setPinned] = useState<string[]>([]);
  const saveRef = useRef<number | null>(null);
  const syncedRef = useRef(false);

  useEffect(() => {
    setPinned(readPinnedFromStorage());
  }, []);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      setPinned(readPinnedFromStorage());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    const supabase = createBrowserClientInstance();
    void (async () => {
      const { data, error } = await getUserSettings(supabase);
      if (error) {
        console.warn("Failed to load pinned nav from account:", error);
        return;
      }
      if (!data) return;

      const remote = data.pinned_nav_hrefs ?? [];
      const local = readPinnedFromStorage();

      if (remote.length === 0) {
        if (local.length > 0) {
          const { error: saveError } = await updatePinnedNavHrefs(
            supabase,
            local,
          );
          if (saveError) {
            console.warn("Failed to sync pinned nav to account:", saveError);
          }
        }
        return;
      }

      const merged =
        local.length === 0 ? remote : [...new Set([...remote, ...local])];
      const normalized = normalizePinnedNavHrefs(merged);
      if (!pinnedArraysEqual(normalized, local)) {
        writePinnedToStorage(normalized);
        setPinned(normalized);
      }
    })();
  }, []);

  const syncToAccount = useCallback((hrefs: string[]) => {
    if (saveRef.current) window.clearTimeout(saveRef.current);
    saveRef.current = window.setTimeout(() => {
      const supabase = createBrowserClientInstance();
      void updatePinnedNavHrefs(supabase, hrefs).then(({ error }) => {
        if (error) {
          console.warn("Failed to sync pinned nav to account:", error);
        }
      });
    }, 400);
  }, []);

  const setPinnedAndPersist = useCallback(
    (next: string[]) => {
      const normalized = normalizePinnedNavHrefs(next);
      setPinned((current) =>
        pinnedArraysEqual(current, normalized) ? current : normalized,
      );
      writePinnedToStorage(normalized);
      syncToAccount(normalized);
    },
    [syncToAccount],
  );

  const togglePin = useCallback(
    (href: string) => {
      const normalizedHref = normalizeNavHref(href);
      if (!isPinnableHref(normalizedHref)) return;
      if (!getSidebarItemByHref(normalizedHref)) return;

      setPinned((current) => {
        const next = current.includes(normalizedHref)
          ? current.filter((item) => item !== normalizedHref)
          : [...current, normalizedHref];
        const normalized = normalizePinnedNavHrefs(next);
        writePinnedToStorage(normalized);
        syncToAccount(normalized);
        return normalized;
      });
    },
    [syncToAccount],
  );

  const isPinned = useCallback(
    (href: string) => pinned.includes(normalizeNavHref(href)),
    [pinned],
  );

  const value = useMemo(
    () => ({
      pinned,
      togglePin,
      isPinned,
      setPinned: setPinnedAndPersist,
    }),
    [pinned, togglePin, isPinned, setPinnedAndPersist],
  );

  return createElement(PinnedNavContext.Provider, { value }, children);
}

export function usePinnedNav() {
  const context = useContext(PinnedNavContext);
  if (!context) {
    throw new Error("usePinnedNav must be used within PinnedNavProvider");
  }
  return context;
}