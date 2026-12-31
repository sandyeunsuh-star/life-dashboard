"use client";

import { useCallback, useState } from "react";

import { FeedThread } from "@/components/feed/feed-thread";
import { MicroPostComposer } from "@/components/feed/micro-post-composer";
import {
  removePostFromThreads,
  upsertPostInThreads,
} from "@/lib/feed/feed-state";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import type { LifeFeedSnapshot, LifeMicroPostRow } from "@/lib/supabase/types/feed";

export function FeedDashboard({ initial }: { initial: LifeFeedSnapshot }) {
  const supabase = createBrowserClientInstance();
  const [threads, setThreads] = useState(initial.threads);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  function handlePosted(post: LifeMicroPostRow) {
    setThreads((current) => upsertPostInThreads(current, post));
    if (!post.parent_id) showToast("Posted.");
  }

  function handleUpdated(post: LifeMicroPostRow) {
    setThreads((current) => upsertPostInThreads(current, post));
  }

  function handleDeleted(id: string) {
    setThreads((current) => removePostFromThreads(current, id));
    showToast("Post deleted.");
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          Journal & Moments
        </p>
        <div className="mt-2">
          <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
            Feed
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-stone-600">
            A quiet line of thoughts — short posts and gentle threads, just for you.
          </p>
        </div>
      </header>

      <MicroPostComposer
        supabase={supabase}
        variant="full"
        onPosted={handlePosted}
        onError={showToast}
        className="mb-8"
      />

      {threads.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-200 bg-white/60 px-5 py-10 text-center text-sm text-stone-500">
          Nothing here yet. Share what&apos;s on your mind above.
        </p>
      ) : (
        <div className="space-y-4">
          {threads.map((thread) => (
            <FeedThread
              key={thread.root.id}
              supabase={supabase}
              thread={thread}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
              onReplyPosted={handlePosted}
              onToast={showToast}
            />
          ))}
        </div>
      )}

      {toast ? (
        <p
          role="status"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-800 shadow-md"
        >
          {toast}
        </p>
      ) : null}
    </main>
  );
}