"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { LifeSidebar } from "@/components/life-sidebar";
import { TopNav } from "@/components/top-nav";
import { PinnedNavProvider } from "@/lib/navigation/use-pinned-nav";

const SIDEBAR_STORAGE_KEY = "life-sidebar-collapsed";
const SIDEBAR_CHANGE_EVENT = "life-sidebar-change";

function subscribeToSidebarState(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, onChange);
  };
}

function getSidebarSnapshot() {
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
}

function getServerSidebarSnapshot() {
  return false;
}

export function LifeShell({ children }: { children: ReactNode }) {
  const sidebarCollapsed = useSyncExternalStore(
    subscribeToSidebarState,
    getSidebarSnapshot,
    getServerSidebarSnapshot,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function toggleSidebar() {
    window.localStorage.setItem(
      SIDEBAR_STORAGE_KEY,
      String(!sidebarCollapsed),
    );
    window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
  }

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  return (
    <PinnedNavProvider>
      <div className="flex min-h-screen flex-col bg-zinc-50">
        <TopNav
          menuOpen={mobileMenuOpen}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />
        <div className="flex min-w-0 flex-1 items-stretch">
          <LifeSidebar
            collapsed={sidebarCollapsed}
            onToggleCollapsed={toggleSidebar}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </PinnedNavProvider>
  );
}
