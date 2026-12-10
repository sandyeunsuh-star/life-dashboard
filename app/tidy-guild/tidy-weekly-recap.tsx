"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { TidyIconBadge } from "@/app/tidy-guild/tidy-icon-picker";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchTidyWeeklyRecapLogs } from "@/lib/supabase/queries/tidy";
import { pointLogRowAmount } from "@/lib/supabase/tidy-point-log";
import {
  TIDY_CATEGORY_COLORS,
  type TidyCategoryColor,
} from "@/lib/supabase/types/tidy-category";
import type {
  TidyPointLogKind,
  TidyWeeklyRecapLog,
} from "@/lib/supabase/types/tidy";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { TIDY_EARN_KINDS } from "@/lib/tidy/constants";
import {
  addKstWeeks,
  formatKstWeekRange,
  getKstMondayDateString,
} from "@/lib/tidy/kst-week";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIME_BLOCKS = [
  { key: "morning", label: "Morning", hours: "5 AM – 11:59 AM" },
  { key: "afternoon", label: "Afternoon", hours: "12 PM – 4:59 PM" },
  { key: "evening", label: "Evening", hours: "5 PM – 8:59 PM" },
  { key: "late-night", label: "Late Night", hours: "9 PM – 4:59 AM" },
] as const;
const RECAP_EARN_KINDS: readonly TidyPointLogKind[] = [
  ...TIDY_EARN_KINDS,
  "apothecary",
];

const CATEGORY_FILL: Record<TidyCategoryColor, string> = {
  sky: "#e0f2fe",
  emerald: "#d1fae5",
  zinc: "#e4e4e7",
  purple: "#f3e8ff",
  indigo: "#e0e7ff",
  rose: "#ffe4e6",
  amber: "#fef3c7",
  teal: "#ccfbf1",
  orange: "#ffedd5",
  lime: "#ecfccb",
};

type RecapCategory = {
  key: string;
  label: string;
  iconKey: string;
  colorToken: TidyCategoryColor;
  points: number;
};

type EarnedLog = {
  points: number;
  title: string;
  dateKey: string;
  hour: number;
  category: RecapCategory;
};

function getWeekDayKeys(weekStart: string): string[] {
  const monday = new Date(`${weekStart}T00:00:00Z`);
  return DAY_LABELS.map((_, index) => {
    const date = new Date(monday.getTime() + index * DAY_MS);
    return date.toISOString().slice(0, 10);
  });
}

function categoryForLog(log: TidyWeeklyRecapLog): RecapCategory {
  const isUncategorizedApothecary =
    log.kind === "apothecary" && log.category_id == null;
  const label =
    log.category?.category_label?.trim() ||
    log.category_label?.trim() ||
    (isUncategorizedApothecary ? "Wellness" : "Uncategorized");
  const iconKey =
    log.category?.icon_key?.trim() ||
    log.icon_key?.trim() ||
    (isUncategorizedApothecary ? "flower-2" : "sparkles");
  const color =
    log.category?.color_token ||
    log.color_token ||
    (isUncategorizedApothecary ? "rose" : "sky");
  const colorToken =
    TIDY_CATEGORY_COLORS.find((entry) => entry.token === color)?.token ?? "sky";
  return {
    key: log.category_id ?? `${label.toLowerCase()}|${iconKey}`,
    label,
    iconKey,
    colorToken,
    points: 0,
  };
}

function logTitle(log: TidyWeeklyRecapLog, categoryLabel: string): string {
  const taskTitle = log.task_title?.trim();
  if (taskTitle) return taskTitle;
  const note = log.note?.trim();
  if (note && note.toLowerCase() !== "quest") return note;
  const reason = log.reason?.trim();
  if (reason && reason.toLowerCase() !== "quest") return reason;
  return categoryLabel;
}

function kstTimeParts(createdAt: string) {
  const kstDate = new Date(new Date(createdAt).getTime() + KST_OFFSET_MS);
  return {
    dateKey: kstDate.toISOString().slice(0, 10),
    hour: kstDate.getUTCHours(),
  };
}

function getTimeBlock(hour: number): (typeof TIME_BLOCKS)[number]["key"] {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "late-night";
}

function SummaryCard({
  label,
  iconKey,
  colorToken,
  children,
}: {
  label: string;
  iconKey?: string;
  colorToken?: TidyCategoryColor;
  children: React.ReactNode;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
        {label}
      </p>
      <div className="flex min-w-0 items-center gap-3">
        {iconKey && colorToken ? (
          <TidyIconBadge iconKey={iconKey} colorToken={colorToken} size="sm" />
        ) : null}
        <div className="min-w-0">{children}</div>
      </div>
    </article>
  );
}

export function TidyWeeklyRecap({
  initialWeekStart,
  referenceNowIso,
  dailyGoal,
  refreshToken,
}: {
  initialWeekStart: string;
  referenceNowIso: string;
  dailyGoal: number;
  refreshToken: number;
}) {
  const [weekStart, setWeekStart] = useState(initialWeekStart);
  const [logs, setLogs] = useState<TidyWeeklyRecapLog[]>([]);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [pinnedDay, setPinnedDay] = useState<number | null>(null);
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(
    null,
  );

  const latestWeekStart = getKstMondayDateString(new Date(referenceNowIso));
  const requestKey = `${weekStart}:${refreshToken}`;
  const loading = loadedRequestKey !== requestKey;
  const visibleError = loading ? null : error;

  useEffect(() => {
    let active = true;

    const supabase = createBrowserClientInstance();
    void fetchTidyWeeklyRecapLogs(supabase, weekStart).then((result) => {
      if (!active) return;
      if (result.error) {
        setLogs([]);
        setError(formatSupabaseError(result.error) || "Could not load this recap.");
      } else {
        setLogs(result.data ?? []);
        setError(null);
      }
      setPinnedDay(null);
      setHoveredDay(null);
      setLoadedRequestKey(requestKey);
    });

    return () => {
      active = false;
    };
  }, [requestKey, weekStart]);

  const recap = useMemo(() => {
    const categories = new Map<string, RecapCategory>();
    const earnedLogs: EarnedLog[] = [];

    for (const log of logs) {
      const points = pointLogRowAmount(log);
      if (
        points <= 0 ||
        !RECAP_EARN_KINDS.includes(log.kind)
      ) {
        continue;
      }
      const category = categoryForLog(log);
      const existing = categories.get(category.key);
      if (existing) {
        existing.points += points;
      } else {
        category.points = points;
        categories.set(category.key, category);
      }
      const time = kstTimeParts(log.created_at);
      earnedLogs.push({
        points,
        title: logTitle(log, category.label),
        dateKey: time.dateKey,
        hour: time.hour,
        category,
      });
    }

    const dayKeys = getWeekDayKeys(weekStart);
    const dayTotals = dayKeys.map((dateKey) =>
      earnedLogs
        .filter((entry) => entry.dateKey === dateKey)
        .reduce((sum, entry) => sum + entry.points, 0),
    );
    const categoryList = [...categories.values()].sort(
      (a, b) => b.points - a.points || a.label.localeCompare(b.label),
    );
    const dayCategories = dayKeys.map((dateKey) => {
      const totals = new Map<string, number>();
      for (const entry of earnedLogs) {
        if (entry.dateKey !== dateKey) continue;
        totals.set(
          entry.category.key,
          (totals.get(entry.category.key) ?? 0) + entry.points,
        );
      }
      return totals;
    });

    const frequencies = new Map<
      string,
      { title: string; count: number; points: number; category: RecapCategory }
    >();
    for (const entry of earnedLogs) {
      const key = entry.title.trim().toLocaleLowerCase();
      const current = frequencies.get(key);
      if (current) {
        current.count += 1;
        current.points += entry.points;
      } else {
        frequencies.set(key, {
          title: entry.title,
          count: 1,
          points: entry.points,
          category: entry.category,
        });
      }
    }
    const biggestAnchor = earnedLogs.reduce<EarnedLog | null>(
      (biggest, entry) => (!biggest || entry.points > biggest.points ? entry : biggest),
      null,
    );
    const mostFrequentWin = [...frequencies.values()].sort(
      (a, b) =>
        b.count - a.count ||
        b.points - a.points ||
        a.title.localeCompare(b.title),
    )[0] ?? null;

    const momentum = TIME_BLOCKS.map((block) => ({
      ...block,
      points: earnedLogs
        .filter((entry) => getTimeBlock(entry.hour) === block.key)
        .reduce((sum, entry) => sum + entry.points, 0),
    }));
    const peakTime = momentum.reduce<(typeof momentum)[number] | null>(
      (peak, block) =>
        block.points > 0 && (!peak || block.points > peak.points) ? block : peak,
      null,
    );

    return {
      totalPoints: earnedLogs.reduce((sum, entry) => sum + entry.points, 0),
      daysHit: dayTotals.filter((points) => points >= dailyGoal).length,
      dayTotals,
      dayCategories,
      dayKeys,
      categoryList,
      biggestAnchor,
      mostFrequentWin,
      momentum,
      peakTime: peakTime?.key ?? null,
    };
  }, [dailyGoal, logs, weekStart]);

  const activeDayIndex = pinnedDay ?? hoveredDay;
  const activeDayTotal =
    activeDayIndex === null ? null : recap.dayTotals[activeDayIndex] ?? 0;
  const chartMax = Math.max(
    dailyGoal,
    ...recap.dayTotals,
    1,
  );
  const chartTop = 22;
  const chartBottom = 188;
  const chartHeight = chartBottom - chartTop;
  const goalY = chartBottom - (dailyGoal / chartMax) * chartHeight;

  return (
    <details
      open
      className="group mb-6 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50 shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 marker:hidden sm:px-5 [&::-webkit-details-marker]:hidden">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">Weekly Recap</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            A few questions to make the week visible.
          </p>
        </div>
        <ChevronDown
          className="size-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="space-y-5 border-t border-zinc-200 px-4 py-4 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setWeekStart((current) => addKstWeeks(current, -1))}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
            aria-label="Show previous week"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <p className="text-center text-sm font-medium tabular-nums text-zinc-800">
            {weekStart === latestWeekStart ? "This week" : "Week of"}{" "}
            {formatKstWeekRange(weekStart)}
          </p>
          <button
            type="button"
            onClick={() => setWeekStart((current) => addKstWeeks(current, 1))}
            disabled={weekStart >= latestWeekStart}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Show next week"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>

        {visibleError ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {visibleError}
          </p>
        ) : null}

        {loading ? (
          <p className="py-8 text-center text-sm text-zinc-500">
            Loading your week…
          </p>
        ) : visibleError ? null : (
          <>
            <section aria-labelledby="weekly-receipt-heading">
              <div className="mb-3">
                <h3
                  id="weekly-receipt-heading"
                  className="text-sm font-semibold text-zinc-900"
                >
                  What carried the week?
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">Your weekly receipt</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <SummaryCard label="Total points logged">
                  <p className="text-xl font-semibold tabular-nums text-zinc-900">
                    {recap.totalPoints.toLocaleString()}{" "}
                    <span className="text-xs font-medium text-zinc-500">pts</span>
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {recap.daysHit} of 7 days hit {dailyGoal} pts
                  </p>
                </SummaryCard>

                <SummaryCard
                  label="Biggest anchor"
                  iconKey={recap.biggestAnchor?.category.iconKey}
                  colorToken={recap.biggestAnchor?.category.colorToken}
                >
                  <p className="truncate text-sm font-semibold text-zinc-900">
                    {recap.biggestAnchor?.title ?? "No wins logged"}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-zinc-500">
                    {recap.biggestAnchor
                      ? `${recap.biggestAnchor.points.toLocaleString()} pts`
                      : "A fresh week starts here"}
                  </p>
                </SummaryCard>

                <SummaryCard
                  label="Most frequent micro-win"
                  iconKey={recap.mostFrequentWin?.category.iconKey}
                  colorToken={recap.mostFrequentWin?.category.colorToken}
                >
                  <p className="truncate text-sm font-semibold text-zinc-900">
                    {recap.mostFrequentWin
                      ? `${recap.mostFrequentWin.title} × ${recap.mostFrequentWin.count}`
                      : "No repeats just yet"}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {recap.mostFrequentWin
                      ? `${recap.mostFrequentWin.points.toLocaleString()} pts total`
                      : "Every win counts"}
                  </p>
                </SummaryCard>
              </div>
            </section>

            <section
              aria-labelledby="category-mix-heading"
              className="rounded-xl border border-zinc-200 bg-white p-4"
            >
              <div className="mb-2">
                <h3
                  id="category-mix-heading"
                  className="text-sm font-semibold text-zinc-900"
                >
                  Where did my energy go each day?
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Daily points by icon category · goal {dailyGoal} pts
                </p>
              </div>

              <div
                className="mb-2 min-h-[3.5rem] rounded-lg bg-zinc-50 px-3 py-2"
                aria-live="polite"
                role="status"
              >
                {activeDayIndex !== null ? (
                  <>
                    <p className="text-xs font-semibold text-zinc-800">
                      {DAY_LABELS[activeDayIndex]} · {recap.dayKeys[activeDayIndex]} ·{" "}
                      {activeDayTotal?.toLocaleString()} pts
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      {recap.categoryList
                        .map((category) => ({
                          category,
                          points:
                            recap.dayCategories[activeDayIndex]?.get(category.key) ??
                            0,
                        }))
                        .filter((entry) => entry.points > 0)
                        .map(({ category, points }) => (
                          <span
                            key={category.key}
                            className="text-[11px] text-zinc-600"
                          >
                            {category.label}{" "}
                            <span className="font-medium tabular-nums text-zinc-900">
                              {points}
                            </span>
                          </span>
                        ))}
                      {activeDayTotal === 0 ? (
                        <span className="text-[11px] text-zinc-500">
                          No points logged
                        </span>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="pt-1 text-xs text-zinc-500">
                    Hover, focus, or tap a day to see its category breakdown.
                  </p>
                )}
              </div>

              <svg
                viewBox="0 0 700 236"
                className="block h-auto w-full overflow-visible"
                role="group"
                aria-label="Monday to Sunday stacked point chart"
              >
                <line
                  x1="38"
                  x2="670"
                  y1={goalY}
                  y2={goalY}
                  stroke="#a1a1aa"
                  strokeDasharray="5 5"
                  strokeWidth="1"
                />
                <text
                  x="38"
                  y={Math.max(12, goalY - 5)}
                  fill="#71717a"
                  fontSize="10"
                >
                  Goal
                </text>
                <line
                  x1="38"
                  x2="670"
                  y1={chartBottom}
                  y2={chartBottom}
                  stroke="#e4e4e7"
                  strokeWidth="1"
                />
                {DAY_LABELS.map((label, dayIndex) => {
                  const center = 74 + dayIndex * 92;
                  let cursor = chartBottom;
                  const segments = recap.categoryList.flatMap((category) => {
                    const points =
                      recap.dayCategories[dayIndex]?.get(category.key) ?? 0;
                    if (points <= 0) return [];
                    const height = (points / chartMax) * chartHeight;
                    cursor -= height;
                    return [{ category, y: cursor, height }];
                  });
                  return (
                    <g
                      key={label}
                      role="button"
                      tabIndex={0}
                      aria-label={`${label}, ${recap.dayTotals[dayIndex]} points`}
                      aria-pressed={pinnedDay === dayIndex}
                      onMouseEnter={() => setHoveredDay(dayIndex)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onFocus={() => setHoveredDay(dayIndex)}
                      onBlur={() => setHoveredDay(null)}
                      onClick={() =>
                        setPinnedDay((current) =>
                          current === dayIndex ? null : dayIndex,
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setPinnedDay((current) =>
                            current === dayIndex ? null : dayIndex,
                          );
                        }
                      }}
                      className="cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
                    >
                      {segments.map(({ category, y, height }) => (
                        <rect
                          key={category.key}
                          x={center - 22}
                          y={y}
                          width="44"
                          height={height}
                          rx="2"
                          fill={CATEGORY_FILL[category.colorToken]}
                          stroke="#ffffff"
                          strokeWidth="1"
                          opacity={
                            highlightedCategory &&
                            highlightedCategory !== category.key
                              ? 0.35
                              : 1
                          }
                        />
                      ))}
                      <rect
                        x={center - 25}
                        y={chartTop}
                        width="50"
                        height={chartBottom - chartTop}
                        fill="transparent"
                      />
                      <text
                        x={center}
                        y="214"
                        textAnchor="middle"
                        fill="#71717a"
                        fontSize="11"
                      >
                        {label}
                      </text>
                      <text
                        x={center}
                        y="228"
                        textAnchor="middle"
                        fill="#a1a1aa"
                        fontSize="9"
                      >
                        {recap.dayTotals[dayIndex]}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="mt-2 flex flex-wrap gap-2">
                {recap.categoryList.map((category) => {
                  const active = highlightedCategory === category.key;
                  return (
                    <button
                      key={category.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setHighlightedCategory((current) =>
                          current === category.key ? null : category.key,
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-700 transition-opacity ${
                        highlightedCategory && !active ? "opacity-45" : ""
                      }`}
                    >
                      <span
                        className="size-2.5 rounded-sm border border-black/5"
                        style={{ backgroundColor: CATEGORY_FILL[category.colorToken] }}
                        aria-hidden
                      />
                      {category.label}
                    </button>
                  );
                })}
                {recap.categoryList.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Category colors will appear as you log points.
                  </p>
                ) : null}
              </div>
            </section>

            <section aria-labelledby="momentum-heading">
              <div className="mb-3">
                <h3
                  id="momentum-heading"
                  className="text-sm font-semibold text-zinc-900"
                >
                  When do I naturally hit my stride?
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Points by local KST time
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {recap.momentum.map((block) => {
                  const share =
                    recap.totalPoints > 0
                      ? Math.round((block.points / recap.totalPoints) * 100)
                      : 0;
                  const isPeak =
                    recap.peakTime === block.key && block.points > 0;
                  return (
                    <article
                      key={block.key}
                      className={`rounded-xl border bg-white p-3 ${
                        isPeak
                          ? "border-zinc-400 bg-zinc-50"
                          : "border-zinc-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div>
                          <h4 className="text-xs font-semibold text-zinc-900">
                            {block.label}
                          </h4>
                          <p className="mt-0.5 text-[10px] text-zinc-500">
                            {block.hours}
                          </p>
                        </div>
                        {isPeak ? (
                          <span className="rounded-full bg-zinc-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-700">
                            Peak
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-3 text-lg font-semibold tabular-nums text-zinc-900">
                        {block.points.toLocaleString()}{" "}
                        <span className="text-[10px] font-medium text-zinc-500">
                          pts
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                        {share}% of the week
                      </p>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className={`h-full rounded-full ${
                            isPeak ? "bg-zinc-700" : "bg-zinc-300"
                          }`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </details>
  );
}
