import type {
  LifeMicroPostRow,
  LifeMicroPostThread,
} from "@/lib/supabase/types/feed";

function findRootId(
  post: LifeMicroPostRow,
  byId: Map<string, LifeMicroPostRow>,
): string {
  let current: LifeMicroPostRow | undefined = post;
  const seen = new Set<string>();
  while (current?.parent_id) {
    if (seen.has(current.id)) break;
    seen.add(current.id);
    const parent = byId.get(current.parent_id);
    if (!parent) break;
    current = parent;
  }
  return current?.id ?? post.id;
}

export function groupMicroPostsIntoThreads(
  posts: LifeMicroPostRow[],
): LifeMicroPostThread[] {
  const byId = new Map(posts.map((post) => [post.id, post]));
  const roots = posts.filter((post) => !post.parent_id);
  const repliesByRoot = new Map<string, LifeMicroPostRow[]>();

  for (const post of posts) {
    if (!post.parent_id) continue;
    const rootId = findRootId(post, byId);
    if (!repliesByRoot.has(rootId)) repliesByRoot.set(rootId, []);
    repliesByRoot.get(rootId)!.push(post);
  }

  for (const list of repliesByRoot.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  const sortedRoots = [...roots].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });

  return sortedRoots.map((root) => ({
    root,
    replies: repliesByRoot.get(root.id) ?? [],
  }));
}