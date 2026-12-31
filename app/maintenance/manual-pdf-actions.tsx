"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import type { ManualFile } from "@/lib/supabase/types/manuals";

export function ManualPdfActions({ files }: { files: ManualFile[] }) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  if (files.length === 0) return null;

  if (files.length === 1) {
    const file = files[0]!;
    return (
      <a
        href={file.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white transition hover:bg-zinc-800"
      >
        Open PDF
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    );
  }

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        id={`${menuId}-trigger`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={`${menuId}-menu`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white transition hover:bg-zinc-800"
      >
        <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
          {files.length} PDFs
        </span>
        Open
        <ChevronDown
          className={`size-3.5 transition ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div
          id={`${menuId}-menu`}
          role="menu"
          aria-labelledby={`${menuId}-trigger`}
          className="absolute bottom-full left-0 right-0 z-20 mb-1 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-lg"
        >
          {files.map((file) => (
            <a
              key={file.path}
              role="menuitem"
              href={file.url}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-zinc-800 hover:bg-zinc-50"
            >
              <span className="min-w-0 truncate font-medium">{file.name}</span>
              <ExternalLink
                className="size-3 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}