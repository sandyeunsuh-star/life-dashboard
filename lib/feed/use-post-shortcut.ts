"use client";

import { useEffect } from "react";

export function usePostKeyboardShortcut(
  enabled: boolean,
  disabled: boolean,
  onPost: () => void,
) {
  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("[data-skip-post-shortcut]")
      ) {
        return;
      }
      event.preventDefault();
      if (disabled) return;
      onPost();
    }

    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [enabled, disabled, onPost]);
}