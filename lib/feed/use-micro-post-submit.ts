"use client";

import { useCallback, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { formatSupabaseError } from "@/lib/supabase/errors";
import { createLifeMicroPost } from "@/lib/supabase/queries/feed";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type { LifeMicroPostRow } from "@/lib/supabase/types/feed";

import { uploadMicroPostPhoto } from "./micro-post-photo";

export function useMicroPostSubmit(supabase: SupabaseClient) {
  const [posting, setPosting] = useState(false);

  const submitPost = useCallback(
    async (input: {
      body: string;
      parentId?: string | null;
      photoFile?: File | null;
    }): Promise<{
      data: LifeMicroPostRow | null;
      error: string | null;
    }> => {
      const trimmed = input.body.trim();
      if (!trimmed && !input.photoFile) {
        return { data: null, error: "Write something or add a photo." };
      }
      if (posting) return { data: null, error: null };

      setPosting(true);
      try {
        let photoUrl: string | null = null;
        if (input.photoFile) {
          const auth = await requireAuthUser(supabase);
          if (auth.error || !auth.user) {
            return { data: null, error: formatSupabaseError(auth.error) };
          }
          const uploaded = await uploadMicroPostPhoto(
            supabase,
            auth.user.id,
            input.photoFile,
          );
          if (uploaded.error || !uploaded.publicUrl) {
            return {
              data: null,
              error: formatSupabaseError(uploaded.error),
            };
          }
          photoUrl = uploaded.publicUrl;
        }

        const result = await createLifeMicroPost(supabase, {
          body: trimmed,
          parent_id: input.parentId ?? null,
          photo_url: photoUrl,
        });

        if (result.error || !result.data) {
          return {
            data: null,
            error: formatSupabaseError(result.error ?? "Could not post."),
          };
        }
        return { data: result.data, error: null };
      } finally {
        setPosting(false);
      }
    },
    [posting, supabase],
  );

  return { submitPost, posting };
}