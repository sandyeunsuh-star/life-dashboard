import type {
  LifeMicroPostRow,
  LifeMicroPostThread,
} from "@/lib/supabase/types/feed";

import { groupMicroPostsIntoThreads } from "./thread-grouping";

export function flattenThreads(threads: LifeMicroPostThread[]): LifeMicroPostRow[] {
  const posts: LifeMicroPostRow[] = [];
  for (const thread of threads) {
    posts.push(thread.root);
    posts.push(...thread.replies);
  }
  return posts;
}

export function upsertPostInThreads(
  threads: LifeMicroPostThread[],
  post: LifeMicroPostRow,
): LifeMicroPostThread[] {
  const existing = flattenThreads(threads);
  const index = existing.findIndex((row) => row.id === post.id);
  const next =
    index >= 0
      ? existing.map((row) => (row.id === post.id ? post : row))
      : [...existing, post];
  return groupMicroPostsIntoThreads(next);
}

function shouldRemovePost(
  post: LifeMicroPostRow,
  deletedId: string,
  byId: Map<string, LifeMicroPostRow>,
): boolean {
  let current: LifeMicroPostRow | undefined = post;
  const guard = new Set<string>();
  while (current) {
    if (current.id === deletedId) return true;
    if (!current.parent_id) return false;
    if (guard.has(current.id)) return false;
    guard.add(current.id);
    current = byId.get(current.parent_id);
  }
  return false;
}

export function removePostFromThreads(
  threads: LifeMicroPostThread[],
  postId: string,
): LifeMicroPostThread[] {
  const existing = flattenThreads(threads);
  const byId = new Map(existing.map((row) => [row.id, row]));
  const kept = existing.filter(
    (row) => !shouldRemovePost(row, postId, byId),
  );
  return groupMicroPostsIntoThreads(kept);
}