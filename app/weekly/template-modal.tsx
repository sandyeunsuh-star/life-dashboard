"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { WeeklyTaskCategoryPopover } from "@/app/weekly/weekly-task-category-popover";
import { WeeklyTaskPointsPicker } from "@/app/weekly/weekly-task-points";
import { SaveShortcutHint } from "@/lib/ui/save-shortcut-hint";
import { useSaveKeyboardShortcut } from "@/lib/ui/use-save-keyboard-shortcut";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";
import {
  DAY_KEYS,
  DAY_LABELS,
  type DayKey,
  type RecurringTemplate,
  type RecurringTemplateTask,
} from "@/lib/weekly/constants";
import {
  normalizeRecurringTemplateDay,
  parseRecurringTemplatePasteLine,
  serializeRecurringTemplateForStorage,
} from "@/lib/weekly/plan-helpers";

type TemplateModalProps = {
  open: boolean;
  template: RecurringTemplate;
  categories: TidyCategory[];
  onClose: () => void;
  onSave: (next: RecurringTemplate) => Promise<void>;
};

type Draft = Record<DayKey, RecurringTemplateTask[]>;

function draftAsTemplate(draft: Draft): RecurringTemplate {
  const next = {} as RecurringTemplate;
  for (const day of DAY_KEYS) {
    next[day] = draft[day];
  }
  return next;
}

function templateToDraft(template: RecurringTemplate): Draft {
  const draft = {} as Draft;
  for (const day of DAY_KEYS) {
    draft[day] = normalizeRecurringTemplateDay(template[day]);
  }
  return draft;
}

function emptyTask(): RecurringTemplateTask {
  return {
    title: "",
    categoryId: null,
    points: 0,
  };
}

function applyTitlePointsFromText(
  title: string,
  currentPoints: number,
): { title: string; points: number } {
  const parsed = parseRecurringTemplatePasteLine(title);
  if (parsed.points > 0) {
    return { title: parsed.title, points: parsed.points };
  }
  return { title, points: currentPoints };
}

export function TemplateModal({
  open,
  template,
  categories,
  onClose,
  onSave,
}: TemplateModalProps) {
  const [draft, setDraft] = useState<Draft>(() => templateToDraft(template));
  const [saving, setSaving] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    if (open) setDraft(templateToDraft(template));
  }, [open, template]);

  const performSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      const nextTemplate = serializeRecurringTemplateForStorage(
        draftAsTemplate(draftRef.current),
      );
      await onSave(nextTemplate);
    } finally {
      setSaving(false);
    }
  }, [onSave, saving]);

  useSaveKeyboardShortcut(open, saving, () => {
    void performSave();
  });

  if (!open) return null;

  function setDayTasks(day: DayKey, tasks: RecurringTemplateTask[]) {
    setDraft((current) => ({ ...current, [day]: tasks }));
  }

  function updateTask(
    day: DayKey,
    index: number,
    patch: Partial<RecurringTemplateTask>,
  ) {
    setDraft((current) => ({
      ...current,
      [day]: current[day].map((task, i) =>
        i === index ? { ...task, ...patch } : task,
      ),
    }));
  }

  function removeTask(day: DayKey, index: number) {
    setDraft((current) => ({
      ...current,
      [day]: current[day].filter((_, i) => i !== index),
    }));
  }

  function addTask(day: DayKey) {
    setDraft((current) => ({
      ...current,
      [day]: [...current[day], emptyTask()],
    }));
  }

  function pasteLines(day: DayKey, text: string) {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) return;
    setDraft((current) => ({
      ...current,
      [day]: [
        ...current[day],
        ...lines.map((line) => {
          const parsed = parseRecurringTemplatePasteLine(line);
          return {
            title: parsed.title,
            categoryId: null,
            points: parsed.points,
          };
        }),
      ],
    }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-zinc-900/20"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal
        aria-labelledby="template-title"
        className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg"
      >
        <div className="border-b border-zinc-200 px-5 py-4">
          <h2
            id="template-title"
            className="text-sm font-semibold text-zinc-900"
          >
            Weekly template
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Category, title, and points per task. Paste multiple lines to quick-add a day.
          </p>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {DAY_KEYS.map((day) => (
            <section key={day}>
              <ProgressLabel day={day} onAdd={() => addTask(day)} />
              <ul className="mt-2 space-y-1.5">
                {draft[day].map((task, index) => (
                  <li
                    key={`${day}-${index}`}
                    className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-zinc-100 bg-zinc-50/50 px-1.5 py-1 sm:flex-nowrap"
                  >
                    <WeeklyTaskCategoryPopover
                      categories={categories}
                      value={task.categoryId}
                      onChange={(categoryId) =>
                        updateTask(day, index, { categoryId })
                      }
                    />
                    <input
                      type="text"
                      value={task.title}
                      onChange={(event) =>
                        updateTask(day, index, { title: event.target.value })
                      }
                      onBlur={(event) => {
                        const next = applyTitlePointsFromText(
                          event.target.value,
                          task.points,
                        );
                        if (
                          next.title !== task.title ||
                          next.points !== task.points
                        ) {
                          updateTask(day, index, next);
                        }
                      }}
                      onPaste={(event) => {
                        const pasted = event.clipboardData.getData("text");
                        if (pasted.includes("\n")) {
                          event.preventDefault();
                          pasteLines(day, pasted);
                          return;
                        }
                        const trimmed = pasted.trim();
                        if (!trimmed) return;
                        const parsed = parseRecurringTemplatePasteLine(trimmed);
                        if (parsed.points <= 0) return;
                        event.preventDefault();
                        updateTask(day, index, {
                          title: parsed.title,
                          points: parsed.points,
                        });
                      }}
                      placeholder="Task title"
                      className="min-w-0 flex-1 border-0 bg-transparent py-1 text-sm text-zinc-900 outline-none"
                    />
                    <div className="ml-auto flex shrink-0 items-center gap-0.5">
                      <WeeklyTaskPointsPicker
                        alwaysVisible
                        value={task.points}
                        onChange={(points) => updateTask(day, index, { points })}
                      />
                      <button
                        type="button"
                        onClick={() => removeTask(day, index)}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-white hover:text-rose-700"
                        aria-label="Remove template task"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {!draft[day].length ? (
                <p className="mt-1 text-[11px] text-zinc-500">No tasks yet.</p>
              ) : null}
            </section>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-5 py-4">
          <SaveShortcutHint />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void performSave()}
            className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save template"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProgressLabel({
  day,
  onAdd,
}: {
  day: DayKey;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold tracking-wide text-zinc-500">
        {DAY_LABELS[day]}
      </span>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
      >
        <Plus className="size-3.5" aria-hidden />
        Add task
      </button>
    </div>
  );
}