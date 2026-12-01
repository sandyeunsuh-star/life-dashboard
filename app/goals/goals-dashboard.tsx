"use client";

import { Check, Pencil, Plus, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { GoalModal } from "@/app/goals/goal-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createAnnualGoal,
  fetchGoalSnapshot,
  initializeGoalSlots,
  saveAnnualGoal,
  saveGoalYear,
} from "@/lib/supabase/queries/goals";
import type { AnnualGoal, GoalSnapshot } from "@/lib/supabase/types/goals";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

const YEARS = [2026, 2027] as const;

function GoalCard({
  goal,
  onOpen,
  onToggle,
  busy,
}: {
  goal: AnnualGoal;
  onOpen: () => void;
  onToggle: () => void;
  busy: boolean;
}) {
  return (
    <article
      onClick={onOpen}
      className="group cursor-pointer rounded-2xl border border-stone-200/90 bg-[#FCFBF9] p-4 shadow-sm transition hover:border-stone-300 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-500">
          GOAL {String(goal.goal_number).padStart(2, "0")} · {goal.category}
        </p>
        <span className="shrink-0 rounded-full border border-stone-200 bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-stone-600">
          +{goal.reward_points} pts
        </span>
      </div>

      <div className="mt-4 flex min-h-14 items-start justify-between gap-3">
        <h2 className="font-serif text-xl font-medium leading-snug text-zinc-900">
          {goal.title || <span className="italic text-stone-400">Add a goal title</span>}
        </h2>
        <button
          type="button"
          disabled={busy || !goal.title.trim()}
          aria-pressed={goal.is_completed}
          aria-label={
            goal.is_completed
              ? `Mark ${goal.title || `Goal ${goal.goal_number}`} in progress`
              : `Mark ${goal.title || `Goal ${goal.goal_number}`} achieved`
          }
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          className={`flex size-8 shrink-0 items-center justify-center rounded-full border transition disabled:opacity-50 ${
            goal.is_completed
              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
              : "border-stone-300 bg-white text-transparent hover:border-stone-500"
          }`}
        >
          <Check className="size-4" aria-hidden />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        {goal.is_completed ? (
          <span className="rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.15em] text-emerald-800">
            Achieved
            {goal.completed_at
              ? ` · ${new Date(`${goal.completed_at}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
              : ""}
          </span>
        ) : (
          <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-stone-400">
            In Progress
          </span>
        )}
        {goal.points_awarded ? (
          <span className="text-[10px] font-medium text-emerald-700">
            Points awarded
          </span>
        ) : null}
      </div>

      {goal.memory_notes ? (
        <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-stone-600">
          {goal.memory_notes}
        </p>
      ) : (
        <p className="mt-4 text-xs italic text-stone-400">
          {goal.title ? "Add a note about how it happened…" : "Click to fill this goal slot."}
        </p>
      )}

      {goal.photo_urls.length > 0 ? (
        <div className="mt-4 flex gap-2">
          {goal.photo_urls.slice(0, 4).map((url, index) => (
            <figure
              key={`${url}-${index}`}
              className="w-16 border border-stone-200 bg-white p-1 pb-2 shadow-sm"
            >
              <img
                src={url}
                alt={goal.photo_captions[index] || goal.title}
                loading="lazy"
                className="aspect-[4/5] w-full object-cover"
              />
              {goal.photo_captions[index] ? (
                <figcaption className="mt-1 truncate text-[8px] text-stone-500">
                  {goal.photo_captions[index]}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function GoalsDashboard({ initial }: { initial: GoalSnapshot }) {
  const supabase = createBrowserClientInstance();
  const [snapshot, setSnapshot] = useState(initial);
  const [editingWord, setEditingWord] = useState(false);
  const [wordDraft, setWordDraft] = useState(
    initial.yearPlaque?.word_of_year ?? "",
  );
  const [intentionDraft, setIntentionDraft] = useState(
    initial.yearPlaque?.intention ?? "",
  );
  const [modalGoal, setModalGoal] = useState<AnnualGoal | null>(null);
  const [loadingYear, setLoadingYear] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [busyGoalId, setBusyGoalId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [toast, setToast] = useState("");

  const achievedCount = useMemo(
    () => snapshot.goals.filter((goal) => goal.is_completed).length,
    [snapshot.goals],
  );

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3800);
  }

  async function changeYear(year: number) {
    if (year === snapshot.year || loadingYear) return;
    setLoadingYear(true);
    setErrorMessage("");
    const result = await fetchGoalSnapshot(supabase, year);
    setLoadingYear(false);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setSnapshot(result.data);
    setWordDraft(result.data.yearPlaque?.word_of_year ?? "");
    setIntentionDraft(result.data.yearPlaque?.intention ?? "");
    setEditingWord(false);
  }

  async function saveWord() {
    setBusyAction("word");
    setErrorMessage("");
    const result = await saveGoalYear(supabase, {
      year: snapshot.year,
      word_of_year: wordDraft,
      intention: intentionDraft,
    });
    setBusyAction("");
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setSnapshot((current) => ({ ...current, yearPlaque: result.data }));
    setEditingWord(false);
  }

  async function initializeSlots() {
    setBusyAction("initialize");
    setErrorMessage("");
    const result = await initializeGoalSlots(supabase, snapshot.year);
    setBusyAction("");
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setSnapshot((current) => ({ ...current, goals: result.data ?? [] }));
  }

  async function addGoal() {
    setBusyAction("add");
    setErrorMessage("");
    const result = await createAnnualGoal(supabase, snapshot.year);
    setBusyAction("");
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setSnapshot((current) => ({
      ...current,
      goals: [...current.goals, result.data as AnnualGoal].sort(
        (a, b) => a.goal_number - b.goal_number,
      ),
    }));
    setModalGoal(result.data);
  }

  async function toggleGoal(goal: AnnualGoal) {
    if (!goal.title.trim()) {
      setErrorMessage("Add a goal title before marking it achieved.");
      return;
    }
    const isCompleted = !goal.is_completed;
    setBusyGoalId(goal.id);
    setErrorMessage("");
    const result = await saveAnnualGoal(supabase, {
      id: goal.id,
      year: goal.year,
      goal_number: goal.goal_number,
      title: goal.title,
      category: goal.category,
      is_completed: isCompleted,
      completed_at: isCompleted
        ? goal.completed_at ?? todayLocalDateIso()
        : null,
      reward_points: goal.reward_points,
      memory_notes: goal.memory_notes,
      photo_urls: goal.photo_urls,
      photo_captions: goal.photo_captions,
    });
    setBusyGoalId(null);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setSnapshot((current) => ({
      ...current,
      goals: current.goals.map((item) =>
        item.id === goal.id ? result.data!.goal : item,
      ),
    }));
    if (result.data.pointsChanged) {
      await revalidateAfterTidyPoints();
      showToast(
        isCompleted
          ? `Goal achieved · +${goal.reward_points} Tidy Guild pts`
          : "Goal moved back to in progress · points reversed",
      );
    }
  }

  function updateGoal(saved: AnnualGoal, pointsChanged: boolean) {
    setSnapshot((current) => ({
      ...current,
      goals: current.goals
        .map((goal) => (goal.id === saved.id ? saved : goal))
        .sort((a, b) => a.goal_number - b.goal_number),
    }));
    setModalGoal(null);
    if (pointsChanged) {
      const message = saved.is_completed
        ? `Goal achieved · +${saved.reward_points} Tidy Guild pts`
        : "Goal moved back to in progress · points reversed";
      void revalidateAfterTidyPoints().then(() => showToast(message));
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 bg-[#F7F5F2] px-4 py-7 pb-28 sm:px-6 sm:py-10">
      <header className="mb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-stone-500">
          Annual intentions · memories in the making
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-zinc-900">
          Goals
        </h1>
      </header>

      <nav
        aria-label="Goal year"
        className="mb-5 inline-flex rounded-xl border border-stone-200/90 bg-[#FCFBF9] p-1"
      >
        {YEARS.map((year) => (
          <button
            key={year}
            type="button"
            disabled={loadingYear}
            onClick={() => void changeYear(year)}
            aria-pressed={snapshot.year === year}
            className={`rounded-lg px-5 py-2 text-sm font-medium transition ${
              snapshot.year === year
                ? "bg-zinc-900 text-white shadow-sm"
                : "text-stone-600 hover:text-zinc-900"
            }`}
          >
            {year}
          </button>
        ))}
      </nav>

      <section className="relative overflow-hidden rounded-2xl border border-stone-200/90 bg-[#FCFBF9] px-5 py-8 text-center shadow-sm sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute inset-x-8 top-3 border-t border-dashed border-stone-200" />
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-stone-500">
          {snapshot.year} WORD OF THE YEAR
        </p>
        {editingWord ? (
          <div className="mx-auto mt-5 max-w-xl space-y-3">
            <label className="block text-left">
              <span className="sr-only">Word of the Year</span>
              <input
                autoFocus
                value={wordDraft}
                onChange={(event) => setWordDraft(event.target.value)}
                placeholder="Your word..."
                className="w-full border-b border-stone-300 bg-transparent px-2 py-2 text-center font-serif text-3xl text-zinc-900 outline-none placeholder:text-stone-300 sm:text-4xl"
              />
            </label>
            <label className="block text-left">
              <span className="sr-only">Intention or mantra</span>
              <input
                value={intentionDraft}
                onChange={(event) => setIntentionDraft(event.target.value)}
                placeholder="A short intention or mantra (optional)"
                className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-center text-sm text-stone-700 outline-none focus:border-stone-400"
              />
            </label>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction === "word"}
                onClick={() => void saveWord()}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
              >
                {busyAction === "word" ? "Saving…" : "Save Word"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWordDraft(snapshot.yearPlaque?.word_of_year ?? "");
                  setIntentionDraft(snapshot.yearPlaque?.intention ?? "");
                  setEditingWord(false);
                }}
                className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex items-center justify-center gap-2">
              <h2 className="font-serif text-3xl font-medium tracking-tight text-zinc-900 sm:text-4xl">
                {snapshot.yearPlaque?.word_of_year || (
                  <span className="italic text-stone-300">Choose your word</span>
                )}
              </h2>
              <button
                type="button"
                onClick={() => setEditingWord(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1.5 text-[10px] font-medium text-stone-500 transition hover:text-zinc-900"
              >
                <Pencil className="size-4" aria-hidden />
                Edit Word
              </button>
            </div>
            {snapshot.yearPlaque?.intention ? (
              <p className="mt-2 font-serif text-sm italic text-stone-600">
                {snapshot.yearPlaque.intention}
              </p>
            ) : null}
          </div>
        )}
        <div className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2">
          <Sparkles className="size-3.5 text-amber-600" aria-hidden />
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-stone-600">
            {achievedCount} / 30 Goals Achieved
          </span>
        </div>
      </section>

      {errorMessage ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </p>
      ) : null}

      <section className="mt-7">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">
              {snapshot.year} Goal Archive
            </p>
            <h2 className="mt-1 font-serif text-2xl font-medium text-zinc-900">
              30 Goals &amp; Memories
            </h2>
          </div>
          <button
            type="button"
            disabled={busyAction === "add"}
            onClick={() => void addGoal()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden />
            {busyAction === "add" ? "Adding…" : "Add Goal"}
          </button>
        </div>

        {snapshot.goals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FCFBF9] px-5 py-12 text-center">
            <h3 className="font-serif text-xl text-zinc-900">
              Make room for 30 possibilities
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-stone-600">
              Create numbered goal slots to fill with plans, small wins, and the
              memories you make along the way.
            </p>
            <button
              type="button"
              disabled={busyAction === "initialize"}
              onClick={() => void initializeSlots()}
              className="mt-5 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              {busyAction === "initialize"
                ? "Preparing your slots…"
                : "Initialize 30 Goal Slots"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {snapshot.goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onOpen={() => setModalGoal(goal)}
                onToggle={() => void toggleGoal(goal)}
                busy={busyGoalId === goal.id}
              />
            ))}
          </div>
        )}
      </section>

      {modalGoal ? (
        <GoalModal
          key={modalGoal.id}
          year={snapshot.year}
          goal={modalGoal}
          onClose={() => setModalGoal(null)}
          onSaved={updateGoal}
        />
      ) : null}

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}
