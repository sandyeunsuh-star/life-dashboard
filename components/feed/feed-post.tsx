"use client";

import {
  Loader2,
  MessageSquarePlus,
  MoreHorizontal,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { MicroPostComposer } from "@/components/feed/micro-post-composer";
import { formatFeedTimestamp } from "@/lib/feed/format-timestamp";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  deleteLifeMicroPost,
  updateLifeMicroPost,
} from "@/lib/supabase/queries/feed";
import type { LifeMicroPostRow } from "@/lib/supabase/types/feed";

type FeedPostProps = {
  supabase: SupabaseClient;
  post: LifeMicroPostRow;
  isRoot?: boolean;
  showThreadLine?: boolean;
  isLastInThread?: boolean;
  onUpdated: (post: LifeMicroPostRow) => void;
  onDeleted: (id: string) => void;
  onReplyPosted: (post: LifeMicroPostRow) => void;
  onToast: (message: string) => void;
};

export function FeedPost({
  supabase,
  post,
  isRoot = false,
  showThreadLine = false,
  isLastInThread = true,
  onUpdated,
  onDeleted,
  onReplyPosted,
  onToast,
}: FeedPostProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [saving, setSaving] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  async function saveEdit() {
    const trimmed = editBody.trim();
    if (!trimmed && !post.photo_url) {
      onToast("Post cannot be empty.");
      return;
    }
    setSaving(true);
    const result = await updateLifeMicroPost(supabase, post.id, { body: trimmed });
    setSaving(false);
    if (result.error || !result.data) {
      onToast(formatSupabaseError(result.error ?? "Could not save."));
      return;
    }
    onUpdated(result.data);
    setEditing(false);
    setMenuOpen(false);
  }

  async function togglePin() {
    if (!isRoot) return;
    const result = await updateLifeMicroPost(supabase, post.id, {
      is_pinned: !post.is_pinned,
    });
    if (result.error || !result.data) {
      onToast(formatSupabaseError(result.error ?? "Could not update pin."));
      return;
    }
    onUpdated(result.data);
    setMenuOpen(false);
  }

  async function remove() {
    if (!window.confirm("Delete this post? Replies will be removed too.")) return;
    setDeleting(true);
    const { error } = await deleteLifeMicroPost(supabase, post.id);
    setDeleting(false);
    if (error) {
      onToast(formatSupabaseError(error));
      return;
    }
    onDeleted(post.id);
    setMenuOpen(false);
  }

  const content = (
    <article className="group relative">
      <div className="flex gap-3">
        {showThreadLine ? (
          <div className="flex w-5 shrink-0 flex-col items-center">
            <div className="mt-2 h-2 w-2 rounded-full border border-stone-300 bg-stone-100" />
            {!isLastInThread ? (
              <div className="min-h-[calc(100%-0.5rem)] w-px flex-1 bg-stone-200" />
            ) : null}
          </div>
        ) : null}
        <div className="min-w-0 flex-1 pb-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {post.is_pinned && isRoot ? (
                <p className="mb-1 inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.16em] text-amber-800/90 uppercase">
                  <Pin className="size-3" />
                  Pinned
                </p>
              ) : null}
              <time
                dateTime={post.created_at}
                className="font-mono text-[10px] tracking-wide text-stone-400"
              >
                {formatFeedTimestamp(post.created_at)}
              </time>
            </div>
            <div className="relative shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="rounded-lg p-1.5 text-stone-400 opacity-0 transition group-hover:opacity-100 hover:bg-stone-100 hover:text-stone-700 focus:opacity-100"
                aria-label="Post actions"
              >
                <MoreHorizontal className="size-4" />
              </button>
              {menuOpen ? (
                <div className="absolute top-full right-0 z-20 mt-1 min-w-[9.5rem] rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
                  {isRoot ? (
                    <MenuItem onClick={() => void togglePin()}>
                      {post.is_pinned ? (
                        <>
                          <PinOff className="size-3.5" /> Unpin
                        </>
                      ) : (
                        <>
                          <Pin className="size-3.5" /> Pin
                        </>
                      )}
                    </MenuItem>
                  ) : null}
                  <MenuItem
                    onClick={() => {
                      setEditBody(post.body);
                      setEditing(true);
                      setMenuOpen(false);
                    }}
                  >
                    Edit
                  </MenuItem>
                  <MenuItem
                    onClick={() => void remove()}
                    className="text-red-700 hover:bg-red-50"
                  >
                    {deleting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    Delete
                  </MenuItem>
                </div>
              ) : null}
            </div>
          </div>

          {editing ? (
            <div className="mt-2 space-y-2">
              <textarea
                value={editBody}
                onChange={(event) => setEditBody(event.target.value)}
                rows={3}
                className="w-full resize-y rounded-xl border border-stone-200 px-3 py-2 text-sm leading-relaxed focus:border-stone-400 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveEdit()}
                  className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditBody(post.body);
                  }}
                  className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs text-stone-600 hover:bg-stone-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              {post.body ? (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-stone-800">
                  {post.body}
                </p>
              ) : null}
              {post.photo_url ? (
                <div className="mt-3 overflow-hidden rounded-xl border border-stone-200">
                  <img
                    src={post.photo_url}
                    alt=""
                    loading="lazy"
                    className="max-h-80 w-full object-cover"
                  />
                </div>
              ) : null}
            </>
          )}

          {!editing ? (
            <button
              type="button"
              onClick={() => setReplyOpen((open) => !open)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-xs font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
            >
              <MessageSquarePlus className="size-3.5" />
              {replyOpen ? "Cancel reply" : "Add to thread"}
            </button>
          ) : null}

          {replyOpen ? (
            <div className="mt-3 border-t border-stone-100 pt-3">
              <MicroPostComposer
                supabase={supabase}
                variant="full"
                parentId={post.id}
                placeholder="Add to this thread…"
                onPosted={(reply) => {
                  onReplyPosted(reply);
                  setReplyOpen(false);
                }}
                onError={onToast}
              />
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );

  return content;
}

function MenuItem({
  children,
  onClick,
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-stone-700 hover:bg-stone-50 ${className}`}
    >
      {children}
    </button>
  );
}