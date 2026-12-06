"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { TidyGoalProgressBars } from "@/app/tidy-guild/tidy-goal-progress-bars";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { fetchTidyGoalProgress } from "@/lib/supabase/queries/tidy-goals";
import type { TidyGoalProgress } from "@/lib/supabase/types/tidy-goals";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

type TidyGuildProgressStripProps = {
  todayDate?: string;
  refreshToken?: number;
};

type LoadedProgress = {
  date: string;
  refreshToken: number;
  progress: TidyGoalProgress;
};

export function TidyGuildProgressStrip({
  todayDate,
  refreshToken = 0,
}: TidyGuildProgressStripProps) {
  const [loadedProgress, setLoadedProgress] = useState<LoadedProgress | null>(
    null,
  );
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    const date = todayDate ?? todayLocalDateIso();
    const supabase = createBrowserClientInstance();
    const { data, error } = await fetchTidyGoalProgress(
      supabase,
      new Date(`${date}T12:00:00`),
    );
    if (error) {
      console.error("[tidy-goals] progress refresh failed:", error.message);
      return;
    }
    if (data && currentRequestId === requestId.current) {
      setLoadedProgress({ date, refreshToken, progress: data });
    }
  }, [refreshToken, todayDate]);

  useEffect(() => {
    void Promise.resolve().then(reload);
    const refresh = () => void reload();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };

    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [reload, refreshToken]);

  const date = todayDate ?? todayLocalDateIso();
  const progressIsCurrent =
    loadedProgress?.date === date &&
    loadedProgress.refreshToken === refreshToken;

  return (
    <section className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
      {progressIsCurrent && loadedProgress ? (
        <TidyGoalProgressBars
          progress={loadedProgress.progress}
          compact
          onProgressChange={(progress) =>
            setLoadedProgress({ date, refreshToken, progress })
          }
        />
      ) : (
        <p className="text-xs text-stone-500" aria-live="polite">
          Refreshing today’s Tidy Guild progress…
        </p>
      )}
    </section>
  );
}