"use client";

import { CalendarPlus, ChevronDown, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { TidyCategorySelector } from "@/app/tidy-guild/tidy-category-selector";
import { QuestBackdateInline } from "@/app/tidy-guild/quest-backdate-inline";
import { TidyIconBadge } from "@/app/tidy-guild/tidy-icon-picker";
import {
  SendToWeeklyInlineBar,
  SendToWeeklyToggle,
  WeeklyScheduleBadge,
  type SendToWeeklyResult,
} from "@/app/tidy-guild/send-to-weekly";
import { tidyRecurrenceLabel } from "@/lib/tidy/constants";
import type { DayKey } from "@/lib/weekly/constants";
import {
  displayMicroSteps,
  microStepProgress,
} from "@/lib/tidy/micro-steps";
import { isTaskEffectivelyComplete } from "@/lib/tidy/task-reset";
import type { TidyTask } from "@/lib/supabase/types/tidy";
import type { TidyCategory, TidyCategoryColor } from "@/lib/supabase/types/tidy-category";

type TaskCardProps = {
  task: TidyTask;
  categories: TidyCategory[];
  onCategoryChange: (task: TidyTask, categoryId: string, category?: TidyCategory) => void;
  onCategoriesChange: (categories: TidyCategory[]) => void;
  claimCount?: number;
  onToggle: () => void;
  onClaim?: () => void;
  onUndoClaim?: () => void;
  undoingClaim?: boolean;
  onToggleStep: (stepId: string, complete: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  weekStart?: string;
  scheduledDay?: DayKey | null;
  onWeeklyResult?: (result: SendToWeeklyResult) => void;
  weekStartForWeekly: string;
  todayDateIso: string;
  referenceNowIso?: string;
  backdating?: boolean;
  onBackdate?: (payload: {
    dateYmd: string;
    created_at: string;
  }) => void;
};

export function TaskCard(props: TaskCardProps) {
  return <TaskCardShell {...props} />;
}

function TaskCardShell({
  task,
  categories,
  onCategoryChange,
  onCategoriesChange,
  claimCount = 0,
  onToggle,
  onClaim,
  onUndoClaim,
  undoingClaim,
  onToggleStep,
  onEdit,
  onDelete,
  weekStart,
  scheduledDay = null,
  onWeeklyResult,
  weekStartForWeekly,
  todayDateIso,
  referenceNowIso,
  backdating,
  onBackdate,
}: TaskCardProps) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [backdateOpen, setBackdateOpen] = useState(false);

  const referenceNow = useMemo(
    () => (referenceNowIso ? new Date(referenceNowIso) : new Date()),
    [referenceNowIso],
  );
  const isAnytime = task.recurrence === "anytime";
  const done = isAnytime
    ? false
    : isTaskEffectivelyComplete(
        task.recurrence,
        task.completed_at,
        referenceNow,
      );
  const steps = displayMicroSteps(task, referenceNow);
  const { done: stepsDone, total: stepsTotal } = microStepProgress(steps);
  const category = categories.find((entry) => entry.id === task.category_id);
  const iconKey = category?.icon_key ?? task.icon_key;
  const colorToken = category?.color_token ?? "sky";

  const showWeekly =
    Boolean(onWeeklyResult) &&
    !isAnytime &&
    weekStartForWeekly.length > 0 &&
    !scheduledDay;

  return (
    <div
      className={`h-full rounded-xl border border-zinc-200 bg-white ${isAnytime ? "" : "shadow-sm"}`}
    >
      <TaskCardHeader
        done={done}
        iconKey={iconKey}
        colorToken={colorToken}
        categories={categories}
        onCategoryChange={(id, selected) => onCategoryChange(task, id, selected)}
        onCategoriesChange={onCategoriesChange}
        task={task}
        isAnytime={isAnytime}
        claimCount={claimCount}
        onToggle={onToggle}
        onClaim={onClaim}
        onUndoClaim={onUndoClaim}
        undoingClaim={undoingClaim}
        onEdit={onEdit}
        onDelete={onDelete}
        stepsTotal={stepsTotal}
        stepsDone={stepsDone}
        stepsOpen={stepsOpen}
        onStepsToggle={() => setStepsOpen((o) => !o)}
        weekStartForWeekly={weekStartForWeekly}
        scheduledDay={scheduledDay}
        showWeekly={showWeekly}
        weeklyOpen={weeklyOpen}
        onWeeklyToggle={() => {
          setBackdateOpen(false);
          setWeeklyOpen((o) => !o);
        }}
        backdateOpen={backdateOpen}
        onBackdateToggle={() => {
          setWeeklyOpen(false);
          setBackdateOpen((o) => !o);
        }}
        hasBackdate={Boolean(onBackdate)}
      />
      {weeklyOpen && showWeekly && onWeeklyResult ? (
        <SendToWeeklyInlineBar
          task={task}
          weekStart={weekStartForWeekly}
          todayDateIso={todayDateIso}
          referenceNow={referenceNow}
          onResult={onWeeklyResult}
          onDone={() => setWeeklyOpen(false)}
        />
      ) : null}
      {backdateOpen && onBackdate ? (
        <QuestBackdateInline
          maxDate={todayDateIso}
          points={task.points}
          loading={backdating}
          onConfirm={(payload) => {
            onBackdate(payload);
            setBackdateOpen(false);
          }}
        />
      ) : null}
      {stepsTotal > 0 && stepsOpen ? (
        <ul className="border-t border-zinc-100 bg-zinc-50/60 px-3 py-2">
          {steps.map((step) => (
            <li key={step.id} className="flex items-center gap-2 py-1.5">
              <input
                type="checkbox"
                checked={step.is_completed}
                onChange={() => onToggleStep(step.id, !step.is_completed)}
                className="size-4 rounded border-zinc-400"
                aria-label={step.title}
              />
              <span
                className={`min-w-0 flex-1 text-sm ${
                  step.is_completed
                    ? "text-zinc-500 line-through"
                    : "text-zinc-900"
                }`}
              >
                {step.title}
              </span>
              <span className="shrink-0 text-xs font-medium tabular-nums text-zinc-600">
                +{step.points}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function TaskCardHeader({
  done,
  iconKey,
  colorToken,
  categories,
  onCategoryChange,
  onCategoriesChange,
  task,
  isAnytime,
  claimCount,
  onToggle,
  onClaim,
  onUndoClaim,
  undoingClaim,
  onEdit,
  onDelete,
  stepsTotal,
  stepsDone,
  stepsOpen,
  onStepsToggle,
  weekStartForWeekly,
  scheduledDay,
  showWeekly,
  weeklyOpen,
  onWeeklyToggle,
  backdateOpen,
  onBackdateToggle,
  hasBackdate,
}: {
  done: boolean;
  iconKey: string;
  colorToken: TidyCategoryColor;
  categories: TidyCategory[];
  onCategoryChange: (categoryId: string, category?: TidyCategory) => void;
  onCategoriesChange: (categories: TidyCategory[]) => void;
  task: TidyTask;
  isAnytime: boolean;
  claimCount: number;
  onToggle: () => void;
  onClaim?: () => void;
  onUndoClaim?: () => void;
  undoingClaim?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  stepsTotal: number;
  stepsDone: number;
  stepsOpen: boolean;
  onStepsToggle: () => void;
  weekStartForWeekly: string;
  scheduledDay?: DayKey | null;
  showWeekly: boolean;
  weeklyOpen: boolean;
  onWeeklyToggle: () => void;
  backdateOpen: boolean;
  onBackdateToggle: () => void;
  hasBackdate: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const stepsBlockingClaim =
    isAnytime && stepsTotal > 0 && stepsDone < stepsTotal;

  return isAnytime ? (
    <div className="relative flex h-full flex-col justify-between p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <TidyIconBadge iconKey={iconKey} colorToken={colorToken} size="sm" />
          <p className="min-w-0 break-words text-sm font-medium leading-snug text-zinc-900 line-clamp-2">
            {task.title}
          </p>
        </div>
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label={`More actions for ${task.title}`}
            aria-expanded={menuOpen}
          >
            <MoreVertical className="size-4" />
          </button>
          {menuOpen ? (
            <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded-lg border border-zinc-200 bg-white p-2 text-sm shadow-lg">
              <span className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Icon category</span>
              <TidyCategorySelector
                categories={categories}
                value={task.category_id ?? ""}
                onChange={(id, selected) => { onCategoryChange(id, selected); setMenuOpen(false); }}
                onCategoriesChange={onCategoriesChange}
              />
              {hasBackdate ? (
                <button type="button" onClick={() => { setMenuOpen(false); onBackdateToggle(); }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-zinc-700 hover:bg-zinc-50">
                  <CalendarPlus className="size-3.5" /> Backdate
                </button>
              ) : null}
              <button type="button" onClick={() => { setMenuOpen(false); onEdit(); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-zinc-700 hover:bg-zinc-50">
                <Pencil className="size-3.5" /> Edit
              </button>
              <button type="button" onClick={() => { setMenuOpen(false); onDelete(); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-red-700 hover:bg-red-50">
                <Trash2 className="size-3.5" /> Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        {claimCount > 0 ? (
          <span className="text-xs text-zinc-500 tabular-nums">{claimCount}× this wk</span>
        ) : (
          <span />
        )}
        <button
          type="button"
          disabled={stepsBlockingClaim}
          onClick={onClaim}
          className="shrink-0 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-zinc-900 transition hover:border-zinc-900 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={`Claim ${task.points} points for ${task.title}`}
        >
          +{task.points} pts
        </button>
      </div>
    </div>
  ) : (
    <div className="flex min-w-0 items-center gap-3 px-3 py-2.5">
      <input
        type="checkbox"
        checked={done}
        onChange={onToggle}
        className="size-4 shrink-0 rounded border-zinc-400"
        aria-label={`Mark ${task.title} complete`}
      />
      <TidyIconBadge iconKey={iconKey} colorToken={colorToken} />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${done ? "text-zinc-500 line-through" : "text-zinc-900"}`}>
          {task.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <p className="text-xs text-zinc-500">+{task.points} pts · {tidyRecurrenceLabel(task.recurrence)}</p>
          {scheduledDay ? (
            <WeeklyScheduleBadge scheduledDay={scheduledDay} weekStart={weekStartForWeekly} />
          ) : showWeekly ? (
            <SendToWeeklyToggle active={weeklyOpen} onToggle={onWeeklyToggle} />
          ) : null}
          {task.bundle_tag ? (
            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-700">{task.bundle_tag}</span>
          ) : null}
          {stepsTotal > 0 ? (
            <button type="button" onClick={onStepsToggle} className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-zinc-700 underline-offset-2 hover:underline">
              {stepsDone}/{stepsTotal} steps <ChevronDown className={`size-3 transition ${stepsOpen ? "rotate-180" : ""}`} />
            </button>
          ) : null}
        </div>
      </div>
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMenuOpen((open) => !open)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900" aria-label={`More actions for ${task.title}`} aria-expanded={menuOpen}>
          <MoreVertical className="size-4" />
        </button>
        {menuOpen ? (
          <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded-lg border border-zinc-200 bg-white p-2 text-sm shadow-lg">
            <span className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Icon category</span>
            <TidyCategorySelector
              categories={categories}
              value={task.category_id ?? ""}
              onChange={(id, selected) => { onCategoryChange(id, selected); setMenuOpen(false); }}
              onCategoriesChange={onCategoriesChange}
            />
            {hasBackdate ? <button type="button" onClick={() => { setMenuOpen(false); onBackdateToggle(); }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-zinc-700 hover:bg-zinc-50"><CalendarPlus className="size-3.5" /> Backdate</button> : null}
            <button type="button" onClick={() => { setMenuOpen(false); onEdit(); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-zinc-700 hover:bg-zinc-50"><Pencil className="size-3.5" /> Edit</button>
            <button type="button" onClick={() => { setMenuOpen(false); onDelete(); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-red-700 hover:bg-red-50"><Trash2 className="size-3.5" /> Delete</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}