"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Disc3,
  ExternalLink,
  Leaf,
  Package,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { HomeBannerEditor } from "@/app/home-hub/home-banner-editor";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { updateHomeBanner } from "@/lib/supabase/queries/user-settings";
import { setMusicVinylSpinning } from "@/lib/supabase/queries/music-lounge";
import { syncWeeklyTaskChecked } from "@/lib/supabase/queries/weekly-tidy-sync";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";
import type { GratitudeMemoryPick } from "@/lib/supabase/types/gratitude";
import type { HomeHubSnapshot, HomeHubVinyl } from "@/lib/supabase/queries/home-hub";
import type { WeeklyDays, WeeklyTask } from "@/lib/weekly/constants";

const cardClass =
  "rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5";

function localDateLabel(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function hexLuminance(color: string) {
  const value = color.replace("#", "");
  if (!/^[\da-f]{6}$/i.test(value)) return 0.9;
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function memoryKey(memory: GratitudeMemoryPick) {
  return `${memory.entryId}:${memory.source}:${memory.label}`;
}

function pickDifferentMemory(
  pool: GratitudeMemoryPick[],
  current: GratitudeMemoryPick | null,
) {
  const options = pool.filter(
    (memory) => !current || memoryKey(memory) !== memoryKey(current),
  );
  const source = options.length ? options : pool;
  return source[Math.floor(Math.random() * source.length)] ?? null;
}

function shipmentTone(status: string) {
  if (status === "Shipped") return "bg-blue-50 text-blue-800";
  if (status === "Customs") return "bg-amber-50 text-amber-900";
  if (status === "Ordered") return "bg-stone-100 text-stone-600";
  return "bg-emerald-50 text-emerald-800";
}

function readableDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function entryExcerpt(entry: HomeHubSnapshot["currentsEntries"][number]) {
  if (entry.mood_note?.trim()) return entry.mood_note.trim();
  return Object.values(entry.prompts)
    .map((value) => value?.trim())
    .find((value): value is string => Boolean(value)) ?? "";
}

function TaskRow({
  task,
  busy,
  onChange,
}: {
  task: WeeklyTask;
  busy: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-xl px-2.5 py-2 transition hover:bg-[#FAF9F6]">
      <input
        type="checkbox"
        checked={task.checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={busy}
        className="sr-only"
        aria-label={`Mark ${task.text} ${task.checked ? "incomplete" : "complete"}`}
      />
      <span
        aria-hidden
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition ${
          task.checked
            ? "border-amber-800 bg-amber-800 text-white"
            : "border-stone-300 bg-white text-transparent"
        } ${busy ? "animate-pulse" : ""}`}
      >
        {task.checked ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      <span className={`min-w-0 flex-1 text-xs leading-relaxed ${task.checked ? "text-stone-400 line-through" : "text-stone-800"}`}>
        {task.text}
      </span>
      {task.points ? (
        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 font-mono text-[9px] text-amber-900">
          +{task.points}
        </span>
      ) : null}
    </label>
  );
}

function CardHeading({
  eyebrow,
  title,
  icon,
  href,
  linkText,
}: {
  eyebrow: string;
  title: string;
  icon: React.ReactNode;
  href: string;
  linkText: string;
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4EEE7] text-amber-900">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[8px] tracking-[0.17em] text-stone-500 uppercase">
            {eyebrow}
          </p>
          <h2 className="mt-0.5 font-serif text-lg leading-tight text-zinc-900">
            {title}
          </h2>
        </div>
      </div>
      <Link
        href={href}
        className="mt-1 inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-amber-800 hover:text-amber-950"
      >
        {linkText}
        <ArrowUpRight className="size-3" aria-hidden />
      </Link>
    </div>
  );
}

function RecordCover({
  record,
  className = "",
}: {
  record: HomeHubVinyl;
  className?: string;
}) {
  return record.cover_url ? (
    <img
      src={record.cover_url}
      alt={`${record.title} by ${record.artist}`}
      className={`object-cover ${className}`}
    />
  ) : (
    <div
      className={`flex items-center justify-center bg-gradient-to-br from-[#E9D7C2] to-[#C9A987] text-amber-950 ${className}`}
      aria-label={`No cover art for ${record.title}`}
    >
      <Disc3 className="size-8" aria-hidden />
    </div>
  );
}

export function HomeHubDashboard({ initial }: { initial: HomeHubSnapshot }) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [weeklyDays, setWeeklyDays] = useState<WeeklyDays>(initial.plan.days);
  const [todayPoints, setTodayPoints] = useState(initial.tidyProgress.today_points);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState(initial.settings.home_banner_url);
  const [bannerColor, setBannerColor] = useState(initial.settings.home_banner_color);
  const [bannerEditorOpen, setBannerEditorOpen] = useState(false);
  const greeting = "Welcome home";
  const dateLabel = localDateLabel(initial.todayDate);
  const [spinningRecord, setSpinningRecord] = useState(initial.spinningRecord);
  const [spinBusy, setSpinBusy] = useState(false);
  const [memory, setMemory] = useState(initial.initialGratitudeMemory);
  const [pattern, setPattern] = useState(initial.todayPattern);
  const [notice, setNotice] = useState("");

  const todayTasks = weeklyDays[initial.todayDayKey] ?? [];
  const progressPercent = Math.min(
    100,
    Math.max(0, (todayPoints / Math.max(1, initial.tidyProgress.daily_goal)) * 100),
  );
  const bannerTextClass =
    bannerUrl || hexLuminance(bannerColor) < 0.42
      ? "text-white"
      : "text-zinc-900";
  const bannerSubtextClass =
    bannerUrl || hexLuminance(bannerColor) < 0.42
      ? "text-white/80"
      : "text-stone-600";

  const saveBanner = useCallback(
    async (patch: {
      home_banner_url?: string | null;
      home_banner_color?: string;
    }) => {
      const result = await updateHomeBanner(supabase, patch);
      if (result.error || !result.data) {
        throw new Error(
          formatSupabaseError(result.error ?? "Could not save your banner settings."),
        );
      }
      setBannerUrl(result.data.home_banner_url);
      setBannerColor(result.data.home_banner_color);
      setNotice("Home banner updated.");
    },
    [supabase],
  );

  async function toggleWeeklyTask(task: WeeklyTask, checked: boolean) {
    if (busyTaskId) return;
    setBusyTaskId(task.id);
    setNotice("");
    try {
      const result = await syncWeeklyTaskChecked(
        supabase,
        initial.plan.id,
        weeklyDays,
        initial.todayDayKey,
        task,
        checked,
      );
      if (result.error) {
        throw new Error(formatSupabaseError(result.error));
      }
      setWeeklyDays(result.days);
      setTodayPoints((current) => Math.max(0, current + result.pointsDelta));
      if (result.pointsDelta !== 0) {
        void revalidateAfterTidyPoints();
        setNotice(
          result.pointsDelta > 0
            ? `Nice work — +${result.pointsDelta} points added today.`
            : `${Math.abs(result.pointsDelta)} points returned to your daily progress.`,
        );
      }
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setBusyTaskId(null);
    }
  }

  async function spinRandomRecord() {
    if (!initial.ownedRecords.length || spinBusy) return;
    const pick =
      initial.ownedRecords[
        Math.floor(Math.random() * initial.ownedRecords.length)
      ];
    if (!pick) return;
    setSpinBusy(true);
    setNotice("");
    try {
      const result = await setMusicVinylSpinning(supabase, pick.id, true);
      if (result.error || !result.data) {
        throw new Error(
          formatSupabaseError(result.error ?? "Could not spin a record."),
        );
      }
      setSpinningRecord({
        id: result.data.id,
        title: result.data.title,
        artist: result.data.artist,
        cover_url: result.data.cover_url,
        genre: result.data.genre,
        release_year: result.data.release_year,
      });
      setNotice(`Now spinning ${result.data.title} by ${result.data.artist}.`);
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setSpinBusy(false);
    }
  }

  function shuffleMemory() {
    const next = pickDifferentMemory(initial.gratitudeMemoryPool, memory);
    if (next) setMemory(next);
  }

  function shufflePattern() {
    const candidates = initial.digitalPapers.filter(
      (item) => item.itemId !== pattern?.itemId,
    );
    if (candidates.length) {
      setPattern(candidates[Math.floor(Math.random() * candidates.length)] ?? null);
    }
  }

  const completedTasks = todayTasks.filter((task) => task.checked).length;
  const bannerStyle = {
    backgroundColor: bannerColor,
  };

  return (
    <main className="min-h-screen bg-[#FAF9F6] px-4 py-6 text-zinc-900 sm:px-6 sm:py-9">
      <div className="mx-auto max-w-6xl">
        <section
          aria-label="Home welcome"
          className="relative mb-4 min-h-56 overflow-hidden rounded-2xl border border-stone-200/90"
          style={bannerStyle}
        >
          {bannerUrl ? (
            <>
              <img
                src={bannerUrl}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-black/5"
              />
            </>
          ) : null}
          <div className="relative flex min-h-56 flex-col justify-between gap-8 p-6 sm:p-9">
            <div className="flex items-center justify-between gap-3">
              <p className={`font-mono text-[9px] tracking-[0.2em] uppercase ${bannerSubtextClass}`}>
                Your little corner of the world
              </p>
              <button
                type="button"
                onClick={() => setBannerEditorOpen((open) => !open)}
                aria-expanded={bannerEditorOpen}
                className={`rounded-full border px-3 py-1.5 text-[10px] font-medium transition ${
                  bannerUrl || hexLuminance(bannerColor) < 0.42
                    ? "border-white/40 bg-black/10 text-white hover:bg-black/20"
                    : "border-stone-300 bg-white/70 text-stone-700 hover:bg-white"
                }`}
              >
                {bannerEditorOpen ? "Done" : "Personalize banner"}
              </button>
            </div>
            <div>
              <p className={`text-xs tracking-wide ${bannerSubtextClass}`}>{dateLabel}</p>
              <h1 className={`mt-2 font-serif text-3xl tracking-tight sm:text-5xl ${bannerTextClass}`}>
                {greeting}, welcome home.
              </h1>
              <p className={`mt-2 max-w-xl text-xs leading-relaxed sm:text-sm ${bannerSubtextClass}`}>
                A thoughtful little overview of what&apos;s happening in your life today.
              </p>
            </div>
          </div>
        </section>

        {bannerEditorOpen ? (
          <div className="mb-5">
            <HomeBannerEditor
              key={bannerColor}
              homeBannerUrl={bannerUrl}
              homeBannerColor={bannerColor}
              onSave={saveBanner}
            />
          </div>
        ) : null}

        <section className={`${cardClass} mb-5`} aria-labelledby="points-heading">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-900">
                <Sparkles className="size-4" aria-hidden />
              </span>
              <div>
                <h2 id="points-heading" className="font-serif text-base">
                  Today&apos;s Points Progress
                </h2>
                <p className="text-[10px] text-stone-500">
                  {todayPoints} of {initial.tidyProgress.daily_goal} Tidy Guild points
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:w-[42%]">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100"
                role="progressbar"
                aria-label="Today's Tidy Guild point progress"
                aria-valuemin={0}
                aria-valuemax={initial.tidyProgress.daily_goal}
                aria-valuenow={Math.min(todayPoints, initial.tidyProgress.daily_goal)}
              >
                <div
                  className="h-full rounded-full bg-amber-700 transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="w-10 text-right font-mono text-[10px] text-stone-500">
                {Math.round(progressPercent)}%
              </span>
            </div>
            <div className="flex gap-2">
              <Link
                href="/tidy-guild"
                className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] font-medium text-stone-700 hover:bg-[#FAF9F6]"
              >
                Tidy Guild →
              </Link>
              <Link
                href="/weekly"
                className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] font-medium text-stone-700 hover:bg-[#FAF9F6]"
              >
                Weekly →
              </Link>
            </div>
          </div>
        </section>

        {notice ? (
          <div
            role="status"
            className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
          >
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
          <div className="space-y-4">
            <section className={cardClass} aria-labelledby="today-weekly-heading">
              <CardHeading
                eyebrow="Daily focus"
                title="Today in Weekly"
                icon={<Check className="size-4" aria-hidden />}
                href="/weekly"
                linkText="Open Full Week"
              />
              <p className="mb-2 ml-10 text-[10px] text-stone-500">
                {completedTasks} of {todayTasks.length} tasks complete
              </p>
              {todayTasks.length ? (
                <div className="space-y-0.5">
                  {todayTasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      busy={busyTaskId !== null}
                      onChange={(checked) => void toggleWeeklyTask(task, checked)}
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  Nothing scheduled today. Enjoy the breathing room.
                </p>
              )}
              <Link
                href="/weekly"
                className="mt-3 inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 hover:text-amber-950"
              >
                Open Full Week →
              </Link>
            </section>

            <section className={cardClass} aria-labelledby="shipments-heading">
              <CardHeading
                eyebrow="On the way"
                title="Shipments"
                icon={<Package className="size-4" aria-hidden />}
                href="/weekly"
                linkText="Weekly"
              />
              {initial.shipments.length ? (
                <div className="space-y-2">
                  {initial.shipments.slice(0, 3).map((shipment) => (
                    <div
                      key={shipment.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF9F6] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        {shipment.tracking_url ? (
                          <a
                            href={shipment.tracking_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-1 truncate text-xs font-medium text-zinc-800 hover:text-amber-900"
                          >
                            {shipment.label}
                            <ExternalLink className="size-3 shrink-0" aria-hidden />
                          </a>
                        ) : (
                          <p className="truncate text-xs font-medium text-zinc-800">
                            {shipment.label}
                          </p>
                        )}
                        {shipment.tracking_number ? (
                          <p className="mt-0.5 truncate font-mono text-[9px] text-stone-500">
                            {shipment.tracking_number}
                          </p>
                        ) : null}
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-medium ${shipmentTone(shipment.status)}`}>
                        {shipment.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  No active parcels to track.
                </p>
              )}
              <Link
                href="/weekly"
                className="mt-3 inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 hover:text-amber-950"
              >
                View logistics in Weekly →
              </Link>
            </section>

            <section className={cardClass} aria-labelledby="currents-heading">
              <CardHeading
                eyebrow={initial.currentPeriod}
                title="Currents"
                icon={<Sparkles className="size-4" aria-hidden />}
                href="/currents"
                linkText="Open Currents"
              />
              {initial.currentsEntries.length ? (
                <div className="space-y-2">
                  {initial.currentsEntries.slice(0, 2).map((entry) => {
                    const excerpt = entryExcerpt(entry);
                    return (
                      <article
                        key={entry.id}
                        className="flex gap-3 rounded-xl bg-[#FAF9F6] p-3"
                      >
                        {entry.photo_urls[0] ? (
                          <img
                            src={entry.photo_urls[0]}
                            alt=""
                            loading="lazy"
                            className="size-14 shrink-0 rounded-lg object-cover"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="font-serif text-sm text-zinc-900">
                            {entry.entry_title?.trim() || entry.period_label}
                          </p>
                          {excerpt ? (
                            <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-stone-600">
                              {excerpt}
                            </p>
                          ) : null}
                          <p className="mt-1 font-mono text-[8px] tracking-wide text-stone-400 uppercase">
                            {readableDate(entry.recorded_at)}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  A new month, a fresh page. Add a Currents entry when you&apos;re ready.
                </p>
              )}
            </section>
          </div>

          <div className="space-y-4">
            <section className={cardClass} aria-labelledby="turntable-heading">
              <CardHeading
                eyebrow="The listening room"
                title="Currently on the Turntable"
                icon={<Disc3 className="size-4" aria-hidden />}
                href="/music-lounge"
                linkText="Music Lounge"
              />
              {spinningRecord ? (
                <div className="flex items-center gap-3 rounded-xl bg-[#FAF9F6] p-3">
                  <RecordCover
                    record={spinningRecord}
                    className="size-[72px] shrink-0 rounded-lg shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-base text-zinc-900">
                      {spinningRecord.title}
                    </p>
                    <p className="truncate text-xs text-stone-600">{spinningRecord.artist}</p>
                    <p className="mt-1 text-[9px] tracking-wide text-stone-500">
                      {[spinningRecord.release_year, spinningRecord.genre]
                        .filter(Boolean)
                        .join(" · ") || "A record in rotation"}
                    </p>
                  </div>
                </div>
              ) : initial.ownedRecords.length ? (
                <div className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center">
                  <p className="font-serif text-sm text-zinc-800">
                    The turntable is waiting for a side.
                  </p>
                  <button
                    type="button"
                    onClick={() => void spinRandomRecord()}
                    disabled={spinBusy}
                    className="mt-3 rounded-full bg-amber-800 px-3.5 py-2 text-[10px] font-medium text-white hover:bg-amber-900 disabled:opacity-50"
                  >
                    {spinBusy ? "Choosing a record…" : "Spin Random Record"}
                  </button>
                </div>
              ) : (
                <Link
                  href="/music-lounge"
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#FAF9F6] px-3 py-4 text-xs font-medium text-amber-900 hover:bg-amber-50"
                >
                  Add a record to start listening
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              )}
            </section>

            <section className={cardClass} aria-labelledby="diffuser-heading">
              <CardHeading
                eyebrow="A little atmosphere"
                title="Currently Vibing To"
                icon={<Leaf className="size-4" aria-hidden />}
                href="/apothecary"
                linkText="The Apothecary"
              />
              {initial.diffuserBlend ? (
                <div className="rounded-xl bg-[#FAF9F6] p-3">
                  <p className="font-serif text-base text-zinc-900">
                    {initial.diffuserBlend.title}
                  </p>
                  {initial.diffuserBlend.recipe.length ? (
                    <p className="mt-1.5 text-[10px] leading-relaxed text-stone-600">
                      {initial.diffuserBlend.recipe
                        .map(({ drops, oil_name }) => `${drops} ${drops === 1 ? "drop" : "drops"} ${oil_name}`)
                        .join(" · ")}
                    </p>
                  ) : (
                    <p className="mt-1 text-[10px] text-stone-500">
                      Your saved diffuser blend
                    </p>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  Choose a blend for today&apos;s diffuser ritual.
                </p>
              )}
            </section>

            <section className={cardClass} aria-labelledby="knitting-heading">
              <CardHeading
                eyebrow="Knitting nook"
                title="Current WIP"
                icon={<Sparkles className="size-4" aria-hidden />}
                href="/creative-room"
                linkText="Creative Room"
              />
              {initial.knittingPattern ? (
                <div className="flex items-center gap-3 rounded-xl bg-[#FAF9F6] p-3">
                  {initial.knittingPattern.cover_url ? (
                    <img
                      src={initial.knittingPattern.cover_url}
                      alt=""
                      loading="lazy"
                      className="size-[72px] shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex size-[72px] shrink-0 items-center justify-center rounded-lg bg-[#E8E2D9] text-amber-900">
                      <Sparkles className="size-5" aria-hidden />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm text-zinc-900">
                      {initial.knittingPattern.title}
                    </p>
                    <p className="truncate text-[10px] text-stone-600">
                      {initial.knittingPattern.designer || "Designer not noted"}
                    </p>
                    <p className="mt-1 text-[9px] leading-relaxed text-stone-500">
                      {[initial.knittingPattern.yarn_weight, initial.knittingPattern.needle_size]
                        .filter(Boolean)
                        .join(" yarn · needles ") || initial.knittingPattern.status}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  A new project is ready to find its way onto your needles.
                </p>
              )}
            </section>

            <section className={cardClass} aria-labelledby="gratitude-heading">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-800">
                    <Sparkles className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="font-mono text-[8px] tracking-[0.17em] text-stone-500 uppercase">
                      A pocket of joy
                    </p>
                    <h2 id="gratitude-heading" className="mt-0.5 font-serif text-lg">
                      What&apos;s Making Me Smile
                    </h2>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={shuffleMemory}
                    disabled={initial.gratitudeMemoryPool.length < 2}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1.5 text-[9px] font-medium text-stone-700 hover:bg-[#FAF9F6] disabled:opacity-40"
                  >
                    <Shuffle className="size-3" aria-hidden />
                    Shuffle
                  </button>
                  <Link
                    href="/gratitude"
                    aria-label="Open Gratitude"
                    className="text-amber-800 hover:text-amber-950"
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
              {memory ? (
                <div className="flex items-center gap-3 rounded-xl bg-[#FAF9F6] p-3">
                  {memory.photoUrl ? (
                    <img
                      src={memory.photoUrl}
                      alt=""
                      loading="lazy"
                      className="size-14 shrink-0 rounded-lg object-cover"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="line-clamp-3 font-serif text-sm leading-relaxed text-zinc-900">
                      “{memory.label}”
                    </p>
                    <p className="mt-1 font-mono text-[8px] tracking-wide text-stone-400 uppercase">
                      {memory.source === "favorite" ? "Favorite thing" : "A small glimmer"}
                      {" · "}
                      {readableDate(memory.entryDate)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  Your saved joys and glimmers will find a place here.
                </p>
              )}
            </section>

            <section className={cardClass} aria-labelledby="pattern-heading">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4EEE7] text-amber-900">
                    <Sparkles className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="font-mono text-[8px] tracking-[0.17em] text-stone-500 uppercase">
                      Collections · Digital papers
                    </p>
                    <h2 id="pattern-heading" className="mt-0.5 font-serif text-lg">
                      Today&apos;s Pattern
                    </h2>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={shufflePattern}
                    disabled={initial.digitalPapers.length < 2}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1.5 text-[9px] font-medium text-stone-700 hover:bg-[#FAF9F6] disabled:opacity-40"
                  >
                    <Shuffle className="size-3" aria-hidden />
                    Shuffle
                  </button>
                  <Link
                    href="/creative-room"
                    aria-label="Open digital paper collections"
                    className="text-amber-800 hover:text-amber-950"
                  >
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
              {pattern ? (
                <Link
                  href="/creative-room"
                  className="group flex items-center gap-3 rounded-xl bg-[#FAF9F6] p-3 transition hover:bg-amber-50/60"
                >
                  <img
                    src={pattern.thumbUrl}
                    alt={pattern.title}
                    loading="lazy"
                    className="size-[136px] shrink-0 rounded-xl border border-stone-200 object-cover shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm text-zinc-900">
                      {pattern.title}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-stone-500">
                      {pattern.collectionName}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[9px] font-medium text-amber-800">
                      Browse papers <ArrowUpRight className="size-3" aria-hidden />
                    </p>
                  </div>
                </Link>
              ) : (
                <p className="rounded-xl bg-[#FAF9F6] px-3 py-4 text-center text-xs text-stone-500">
                  Add a paper swatch in Collections to start your daily inspiration shelf.
                </p>
              )}
            </section>
          </div>
        </div>

      </div>
    </main>
  );
}
