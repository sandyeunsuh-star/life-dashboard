"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

import { MicroPostComposer } from "@/components/feed/micro-post-composer";
import { createBrowserClientInstance } from "@/lib/supabase/client";

export function QuickFeedPostWidget() {
  const supabase = createBrowserClientInstance();
  const [toast, setToast] = useState<string | null>(null);

  const showPosted = useCallback(() => {
    setToast("posted");
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  return (
    <section className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-mono text-[10px] font-medium tracking-[0.14em] text-stone-500 uppercase">
          Quick feed post
        </h2>
        <Link
          href="/feed"
          className="text-[11px] font-medium text-stone-600 underline-offset-2 hover:text-stone-900 hover:underline"
        >
          Open feed
        </Link>
      </div>
      <MicroPostComposer
        supabase={supabase}
        variant="compact"
        placeholder="Post a quick update to Feed…"
        onPosted={() => showPosted()}
        onError={(message) => {
          setToast(`error:${message}`);
          window.setTimeout(() => setToast(null), 4200);
        }}
      />
      {toast === "posted" ? (
        <p className="mt-2 text-xs text-stone-600">
          Posted to Feed.{" "}
          <Link href="/feed" className="font-medium text-stone-800 underline-offset-2 hover:underline">
            View feed →
          </Link>
        </p>
      ) : null}
      {toast?.startsWith("error:") ? (
        <p className="mt-2 text-xs text-red-700">{toast.slice(6)}</p>
      ) : null}
    </section>
  );
}