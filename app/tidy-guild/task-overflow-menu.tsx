"use client";

import { MoreVertical } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

const MENU_WIDTH_PX = 256;
const VIEWPORT_GUTTER_PX = 12;
/** Align menu to trigger start when trigger sits in the left grid column */
const FLIP_TO_START_IF_TRIGGER_RIGHT_LT = 290;

type TaskOverflowMenuProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerLabel: string;
  triggerClassName?: string;
  children: ReactNode;
};

export function TaskOverflowMenu({
  open,
  onOpenChange,
  triggerLabel,
  triggerClassName = "rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900",
  children,
}: TaskOverflowMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  const [style, setStyle] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const maxWidth = Math.min(
      MENU_WIDTH_PX,
      window.innerWidth - VIEWPORT_GUTTER_PX * 2,
    );
    let left = rect.right - maxWidth;
    if (
      left < VIEWPORT_GUTTER_PX ||
      rect.right < FLIP_TO_START_IF_TRIGGER_RIGHT_LT
    ) {
      left = rect.left;
    }
    left = Math.max(
      VIEWPORT_GUTTER_PX,
      Math.min(left, window.innerWidth - maxWidth - VIEWPORT_GUTTER_PX),
    );

    setStyle({
      top: rect.bottom + 4,
      left,
      width: maxWidth,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onScrollOrResize = () => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => onOpenChange(!open)}
        className={triggerClassName}
        aria-label={triggerLabel}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MoreVertical className="size-4" />
      </button>
      {mounted && open && style
        ? createPortal(
            <>
              <button
                type="button"
                className="fixed inset-0 z-[60]"
                aria-label="Close menu"
                onClick={() => onOpenChange(false)}
              />
              <div
                role="menu"
                className="fixed z-[70] max-w-[calc(100vw-24px)] rounded-lg border border-zinc-200 bg-white p-2 text-sm shadow-lg"
                style={{
                  top: style.top,
                  left: style.left,
                  width: style.width,
                }}
              >
                {children}
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}