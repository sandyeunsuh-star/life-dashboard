"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

import { FeedPost } from "@/components/feed/feed-post";
import type {
  LifeMicroPostRow,
  LifeMicroPostThread,
} from "@/lib/supabase/types/feed";

type FeedThreadProps = {
  supabase: SupabaseClient;
  thread: LifeMicroPostThread;
  onUpdated: (post: LifeMicroPostRow) => void;
  onDeleted: (id: string) => void;
  onReplyPosted: (post: LifeMicroPostRow) => void;
  onToast: (message: string) => void;
};

export function FeedThread({
  supabase,
  thread,
  onUpdated,
  onDeleted,
  onReplyPosted,
  onToast,
}: FeedThreadProps) {
  const replies = thread.replies;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white/90 px-4 py-4 shadow-xs sm:px-5">
      <FeedPost
        supabase={supabase}
        post={thread.root}
        isRoot
        onUpdated={onUpdated}
        onDeleted={onDeleted}
        onReplyPosted={onReplyPosted}
        onToast={onToast}
      />
      {replies.length > 0 ? (
        <div className="ml-1 border-t border-stone-100 pt-1 pl-2">
          {replies.map((reply, index) => (
            <FeedPost
              key={reply.id}
              supabase={supabase}
              post={reply}
              showThreadLine
              isLastInThread={index === replies.length - 1}
              onUpdated={onUpdated}
              onDeleted={onDeleted}
              onReplyPosted={onReplyPosted}
              onToast={onToast}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}