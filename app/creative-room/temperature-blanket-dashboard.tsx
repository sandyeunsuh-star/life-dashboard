"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  createTemperatureBlanketBand,
  deleteTemperatureBlanketBand,
  initializeTemperatureBlanketBands,
  reorderTemperatureBlanketBands,
  updateTemperatureBlanketBand,
  upsertTemperatureBlanketDay,
} from "@/lib/supabase/queries/temperature-blanket";
import type {
  TemperatureBlanketBandInput,
  TemperatureBlanketBandRow,
  TemperatureBlanketDayRow,
} from "@/lib/supabase/types/temperature-blanket";
import {
  DEFAULT_TEMPERATURE_BLANKET_BANDS,
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatTemperature,
  formatTemperatureBandRange,
  matchTemperatureBlanketBand,
} from "@/lib/temperature-blanket";
import { formatSupabaseError } from "@/lib/supabase/errors";

const YEAR = 2027;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function daysInMonth(monthIndex: number) {
  return new Date(Date.UTC(YEAR, monthIndex + 1, 0)).getUTCDate();
}

function dateKey(monthIndex: number, day: number) {
  return `${YEAR}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function displayDate(date: string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", options).format(
    new Date(`${date}T12:00:00`),
  );
}

function moveDate(date: string, offset: number) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + offset);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

function numericValue(text: string): number | null {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

type TemperatureBandEditorProps = {
  band: TemperatureBlanketBandRow;
  rowCount: number;
  index: number;
  total: number;
  saving: boolean;
  onSave: (id: string, input: TemperatureBlanketBandInput) => void;
  onMove: (id: string, offset: number) => void;
  onDelete: (band: TemperatureBlanketBandRow) => void;
};

function TemperatureBandEditor({
  band,
  rowCount,
  index,
  total,
  saving,
  onSave,
  onMove,
  onDelete,
}: TemperatureBandEditorProps) {
  const [draft, setDraft] = useState<TemperatureBlanketBandInput>({
    min_temp_f: band.min_temp_f,
    max_temp_f: band.max_temp_f,
    yarn_name: band.yarn_name,
    hex_color: band.hex_color,
    brand: band.brand,
  });

  function updateDraft<Key extends keyof TemperatureBlanketBandInput>(
    key: Key,
    value: TemperatureBlanketBandInput[Key],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(band.id, draft);
  }

  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-3 sm:grid-cols-[minmax(190px,1.3fr)_minmax(160px,1fr)_minmax(140px,1fr)_auto_auto] sm:items-end"
    >
      <div>
        <p className="mb-1 text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
          Temperature bands
        </p>
        <div className="mb-2 flex gap-3 text-xs font-medium text-zinc-700">
          <span>{formatTemperatureBandRange(draft, "F")}</span>
          <span>{formatTemperatureBandRange(draft, "C")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor={`band-min-${band.id}`}>
            Minimum temperature in Fahrenheit
          </label>
          <input
            id={`band-min-${band.id}`}
            type="number"
            step="1"
            value={draft.min_temp_f ?? ""}
            onChange={(event) =>
              updateDraft(
                "min_temp_f",
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
            placeholder="−∞"
            className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none"
          />
          <span className="text-xs text-zinc-400">to</span>
          <label className="sr-only" htmlFor={`band-max-${band.id}`}>
            Maximum temperature in Fahrenheit
          </label>
          <input
            id={`band-max-${band.id}`}
            type="number"
            step="1"
            value={draft.max_temp_f ?? ""}
            onChange={(event) =>
              updateDraft(
                "max_temp_f",
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
            placeholder="+∞"
            className="w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none"
          />
          <span className="text-[10px] text-zinc-500">°F</span>
        </div>
      </div>

      <div>
        <label
          htmlFor={`band-name-${band.id}`}
          className="mb-1 block text-[10px] font-medium tracking-wide text-zinc-500 uppercase"
        >
          Yarn color
        </label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={draft.hex_color}
            onChange={(event) => updateDraft("hex_color", event.target.value)}
            aria-label={`Color swatch for ${draft.yarn_name}`}
            className="size-8 cursor-pointer rounded-md border border-zinc-200 bg-white p-0.5"
          />
          <span className="font-mono text-[10px] text-zinc-500">
            {draft.hex_color.toUpperCase()}
          </span>
        </div>
        <input
          id={`band-name-${band.id}`}
          value={draft.yarn_name}
          onChange={(event) => updateDraft("yarn_name", event.target.value)}
          aria-label="Yarn color name"
          placeholder="Yarn color name"
          className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor={`band-brand-${band.id}`}
          className="mb-1 block text-[10px] font-medium tracking-wide text-zinc-500 uppercase"
        >
          Brand / dye lot
        </label>
        <input
          id={`band-brand-${band.id}`}
          value={draft.brand ?? ""}
          onChange={(event) => updateDraft("brand", event.target.value)}
          placeholder="Optional"
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 focus:border-zinc-400 focus:outline-none"
        />
      </div>

      <span className="inline-flex h-7 items-center justify-center rounded-full bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-600">
        {rowCount} {rowCount === 1 ? "day" : "days"}
      </span>

      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => onMove(band.id, -1)}
          disabled={index === 0 || saving}
          aria-label={`Move ${band.yarn_name} band up`}
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30"
        >
          <ArrowUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onMove(band.id, 1)}
          disabled={index === total - 1 || saving}
          aria-label={`Move ${band.yarn_name} band down`}
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30"
        >
          <ArrowDown className="size-3.5" aria-hidden />
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => onDelete(band)}
          disabled={saving}
          aria-label={`Delete ${band.yarn_name} band`}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50"
        >
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>
    </form>
  );
}

export function TemperatureBlanketDashboard({
  initialBands,
  initialDays,
}: {
  initialBands: TemperatureBlanketBandRow[];
  initialDays: TemperatureBlanketDayRow[];
}) {
  const [bands, setBands] = useState(initialBands);
  const [days, setDays] = useState(initialDays);
  const [selectedDate, setSelectedDate] = useState(`${YEAR}-01-01`);
  const initialDay = initialDays.find((day) => day.day_date === `${YEAR}-01-01`);
  const [fahrenheitText, setFahrenheitText] = useState(
    initialDay?.temp_f.toString() ?? "",
  );
  const [celsiusText, setCelsiusText] = useState(initialDay?.temp_c.toString() ?? "");
  const [temperatureSource, setTemperatureSource] = useState<"F" | "C">("F");
  const [isKnitted, setIsKnitted] = useState(initialDay?.is_knitted ?? false);
  const [dayNote, setDayNote] = useState(initialDay?.note ?? "");
  const [savingBandId, setSavingBandId] = useState<string | null>(null);
  const [savingDay, setSavingDay] = useState(false);
  const [mutatingBands, setMutatingBands] = useState(false);
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  } | null>(null);

  const daysByDate = useMemo(
    () => new Map(days.map((day) => [day.day_date, day])),
    [days],
  );

  const selectedDay = daysByDate.get(selectedDate);
  const parsedFahrenheit = numericValue(fahrenheitText);
  const parsedCelsius = numericValue(celsiusText);
  const matchedBand =
    parsedFahrenheit === null
      ? undefined
      : matchTemperatureBlanketBand(parsedFahrenheit, bands);
  const loggedCount = days.filter((day) => Number.isFinite(day.temp_f)).length;
  const knittedCount = days.filter(
    (day) => day.is_knitted && Number.isFinite(day.temp_f),
  ).length;
  const queuedCount = loggedCount - knittedCount;

  function showFeedback(message: string, error = false) {
    setFeedback({ message, error });
  }

  function syncDayDraft(day: TemperatureBlanketDayRow | undefined) {
    setFahrenheitText(day?.temp_f.toString() ?? "");
    setCelsiusText(day?.temp_c.toString() ?? "");
    setTemperatureSource("F");
    setIsKnitted(day?.is_knitted ?? false);
    setDayNote(day?.note ?? "");
  }

  async function initializePalette() {
    setMutatingBands(true);
    setFeedback(null);
    const result = await initializeTemperatureBlanketBands(
      createBrowserClientInstance(),
      DEFAULT_TEMPERATURE_BLANKET_BANDS,
    );
    setMutatingBands(false);
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not initialize the palette."),
        true,
      );
      return;
    }
    setBands(result.data);
    showFeedback("Your 16-color temperature palette is ready.");
  }

  async function addBand() {
    setMutatingBands(true);
    setFeedback(null);
    const result = await createTemperatureBlanketBand(
      createBrowserClientInstance(),
      {
        min_temp_f: 0,
        max_temp_f: 0,
        yarn_name: "New yarn",
        hex_color: "#808080",
        brand: null,
      },
    );
    setMutatingBands(false);
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not add that band."),
        true,
      );
      return;
    }
    setBands((current) => [...current, result.data!]);
    showFeedback("Yarn band added. Set its range, color, and name.");
  }

  async function saveBand(id: string, input: TemperatureBlanketBandInput) {
    setSavingBandId(id);
    setFeedback(null);
    const result = await updateTemperatureBlanketBand(
      createBrowserClientInstance(),
      id,
      input,
    );
    setSavingBandId(null);
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not save that yarn band."),
        true,
      );
      return;
    }
    setBands((current) =>
      current.map((band) => (band.id === id ? result.data! : band)),
    );
    showFeedback("Yarn color key updated.");
  }

  async function moveBand(id: string, offset: number) {
    if (mutatingBands) return;
    const previous = bands;
    const currentIndex = bands.findIndex((band) => band.id === id);
    const nextIndex = currentIndex + offset;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= bands.length) return;
    const reordered = [...bands];
    [reordered[currentIndex], reordered[nextIndex]] = [
      reordered[nextIndex],
      reordered[currentIndex],
    ];
    const ordered = reordered.map((band, sort_order) => ({
      ...band,
      sort_order,
    }));
    setBands(ordered);
    setMutatingBands(true);
    const result = await reorderTemperatureBlanketBands(
      createBrowserClientInstance(),
      ordered.map((band) => band.id),
    );
    setMutatingBands(false);
    if (result.error) {
      setBands(previous);
      showFeedback(formatSupabaseError(result.error), true);
    }
  }

  async function removeBand(band: TemperatureBlanketBandRow) {
    if (mutatingBands) return;
    const previous = bands;
    setBands((current) => current.filter((item) => item.id !== band.id));
    setMutatingBands(true);
    const result = await deleteTemperatureBlanketBand(
      createBrowserClientInstance(),
      band.id,
    );
    setMutatingBands(false);
    if (result.error) {
      setBands(previous);
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    showFeedback("Yarn band deleted.");
  }

  function changeFahrenheit(value: string) {
    setTemperatureSource("F");
    setFahrenheitText(value);
    if (!value.trim()) {
      setCelsiusText("");
      return;
    }
    const parsed = Number(value);
    setCelsiusText(
      Number.isFinite(parsed) ? fahrenheitToCelsius(parsed).toFixed(1) : "",
    );
  }

  function changeCelsius(value: string) {
    setTemperatureSource("C");
    setCelsiusText(value);
    if (!value.trim()) {
      setFahrenheitText("");
      return;
    }
    const parsed = Number(value);
    setFahrenheitText(
      Number.isFinite(parsed) ? celsiusToFahrenheit(parsed).toFixed(1) : "",
    );
  }

  async function saveDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const enteredValue =
      temperatureSource === "F" ? parsedFahrenheit : parsedCelsius;
    if (enteredValue === null) {
      showFeedback("Enter a temperature in °F or °C before saving.", true);
      return;
    }
    const temp_f =
      temperatureSource === "F"
        ? enteredValue
        : celsiusToFahrenheit(enteredValue);
    const temp_c =
      temperatureSource === "C"
        ? enteredValue
        : fahrenheitToCelsius(enteredValue);

    setSavingDay(true);
    setFeedback(null);
    const result = await upsertTemperatureBlanketDay(
      createBrowserClientInstance(),
      {
        day_date: selectedDate,
        temp_f,
        temp_c,
        is_knitted: isKnitted,
        note: dayNote,
      },
    );
    setSavingDay(false);
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not save that day."),
        true,
      );
      return;
    }
    setDays((current) =>
      [...current.filter((day) => day.day_date !== selectedDate), result.data!]
        .sort((a, b) => a.day_date.localeCompare(b.day_date)),
    );
    syncDayDraft(result.data);
    showFeedback("Temperature row saved.");
  }

  function selectDate(date: string, scrollToLogger = false) {
    setSelectedDate(date);
    syncDayDraft(daysByDate.get(date));
    if (scrollToLogger) {
      document
        .getElementById("temperature-logger")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderMonthDays(monthIndex: number) {
    return Array.from({ length: daysInMonth(monthIndex) }, (_, index) => {
      const dayNumber = index + 1;
      const date = dateKey(monthIndex, dayNumber);
      const day = daysByDate.get(date);
      const band = day
        ? matchTemperatureBlanketBand(day.temp_f, bands)
        : undefined;
      const selected = date === selectedDate;
      const label = day
        ? `${displayDate(date, { month: "long", day: "numeric", year: "numeric" })}, ${formatTemperature(day.temp_f, "F")} / ${formatTemperature(day.temp_c, "C")}, ${band?.yarn_name ?? "no yarn match"}${day.is_knitted ? ", knitted" : ", queued to knit"}`
        : displayDate(date, {
            month: "long",
            day: "numeric",
            year: "numeric",
          });
      return (
        <button
          key={date}
          type="button"
          onClick={() => selectDate(date)}
          title={label}
          aria-label={`Select ${label}`}
          aria-pressed={selected}
          className={`relative flex aspect-square flex-col items-center justify-center rounded-lg border text-[10px] transition ${
            selected
              ? "border-zinc-900 bg-zinc-900 font-semibold text-white"
              : day
                ? "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400"
                : "border-transparent text-zinc-500 hover:border-zinc-200 hover:bg-white"
          }`}
        >
          {dayNumber}
          {day ? (
            <span
              aria-hidden
              className={`mt-0.5 size-1.5 rounded-full ${
                selected ? "bg-white" : ""
              }`}
              style={
                selected
                  ? undefined
                  : { backgroundColor: band?.hex_color ?? "#a1a1aa" }
              }
            />
          ) : null}
          {day?.is_knitted ? (
            <Check
              className="absolute right-0.5 top-0.5 size-2 text-emerald-700"
              aria-hidden
            />
          ) : null}
        </button>
      );
    });
  }

  const selectedDateStart = `${YEAR}-01-01`;
  const selectedDateEnd = `${YEAR}-12-31`;

  return (
    <div className="space-y-8 text-zinc-900">
      <header className="border-b border-zinc-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.2em] text-zinc-500 uppercase">
          Creative Room · 2027
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
          Temperature Blanket
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
          One daily temperature, one yarn color, and a year of small stitches.
        </p>
      </header>

      {feedback ? (
        <p
          role={feedback.error ? "alert" : "status"}
          className={`rounded-xl border px-3 py-2 text-sm ${
            feedback.error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-zinc-200 bg-white text-zinc-600"
          }`}
        >
          {feedback.message}
        </p>
      ) : null}

      <section
        aria-labelledby="yarn-key-heading"
        className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="yarn-key-heading"
              className="font-serif text-2xl font-medium tracking-tight"
            >
              Yarn Color Key
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Set your temperature ranges in °F; the °C labels update
              automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteCollapsed((collapsed) => !collapsed)}
              aria-expanded={!paletteCollapsed}
              aria-controls="temperature-yarn-bands"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
            >
              {paletteCollapsed ? (
                <ChevronDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronUp className="size-3.5" aria-hidden />
              )}
              {paletteCollapsed ? `Edit key (${bands.length})` : "Collapse key"}
            </button>
            <button
              type="button"
              onClick={() => void addBand()}
              disabled={mutatingBands}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden />
              Add band
            </button>
          </div>
        </div>

        <div id="temperature-yarn-bands">
          {paletteCollapsed ? (
            <div
              className="mt-5 flex items-center gap-1"
              aria-label="Configured yarn color swatches"
            >
              {bands.map((band) => (
                <span
                  key={band.id}
                  title={`${band.yarn_name} · ${formatTemperatureBandRange(band, "F")} / ${formatTemperatureBandRange(band, "C")}`}
                  className="h-4 min-w-1 flex-1 rounded-sm border border-black/5"
                  style={{ backgroundColor: band.hex_color }}
                />
              ))}
            </div>
          ) : bands.length ? (
            <div className="mt-5 grid gap-3">
              {bands.map((band, index) => {
                const rowCount = days.reduce((count, day) => {
                  return (
                    count +
                    (matchTemperatureBlanketBand(day.temp_f, bands)?.id ===
                    band.id
                      ? 1
                      : 0)
                  );
                }, 0);
                return (
                  <TemperatureBandEditor
                    key={`${band.id}-${band.updated_at}`}
                    band={band}
                    rowCount={rowCount}
                    index={index}
                    total={bands.length}
                    saving={savingBandId === band.id || mutatingBands}
                    onSave={(id, input) => void saveBand(id, input)}
                    onMove={(id, offset) => void moveBand(id, offset)}
                    onDelete={(item) => void removeBand(item)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-8 text-center">
              <p className="font-serif text-lg">
                Start with a harmonious palette
              </p>
              <p className="mt-1 text-sm text-zinc-600">
                Create 16 five-degree bands from freezing temperatures through
                100°F+.
              </p>
              <button
                type="button"
                onClick={() => void initializePalette()}
                disabled={mutatingBands}
                className="mt-4 rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50"
              >
                {mutatingBands
                  ? "Preparing palette…"
                  : "Initialize Default 5°F Palette (< 0°C / 32°F up to 38°C / 100°F+)"}
              </button>
            </div>
          )}
        </div>
      </section>

      <section
        aria-labelledby="blanket-preview-heading"
        className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="blanket-preview-heading"
              className="font-serif text-2xl font-medium tracking-tight"
            >
              Blanket Preview
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Each stripe represents one day of 2027. Select a stripe to log it.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">
              {loggedCount} / 365 Days Logged
            </span>
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">
              {knittedCount} / 365 Rows Knitted
            </span>
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">
              {queuedCount} Rows Queued to Knit
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
          {MONTHS.map((month, monthIndex) => (
            <div key={month} className="min-w-0">
              <h3 className="mb-1 text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                {month.slice(0, 3)}
              </h3>
              <div className="flex flex-col gap-0.5">
                {Array.from(
                  { length: daysInMonth(monthIndex) },
                  (_, index) => {
                    const date = dateKey(monthIndex, index + 1);
                    const day = daysByDate.get(date);
                    const band = day
                      ? matchTemperatureBlanketBand(day.temp_f, bands)
                      : undefined;
                    const title = day
                      ? `${displayDate(date, { month: "short", day: "numeric", year: "numeric" })} · ${formatTemperature(day.temp_f, "F")} / ${formatTemperature(day.temp_c, "C")} · ${band?.yarn_name ?? "No yarn match"} · ${day.is_knitted ? "Knitted" : "Queued to knit"}`
                      : `${displayDate(date, { month: "short", day: "numeric", year: "numeric" })} · No temperature logged · Not knitted`;
                    return (
                      <button
                        key={date}
                        type="button"
                        onClick={() => selectDate(date, true)}
                        title={title}
                        aria-label={`Select ${title}`}
                        className={`h-2.5 w-full rounded-sm transition hover:ring-2 hover:ring-zinc-500 ${
                          day && band
                            ? day.is_knitted
                              ? "border-y-2 border-zinc-900/50"
                              : "border-y border-white/70"
                            : "border-y border-zinc-200 bg-zinc-100"
                        }`}
                        style={
                          band
                            ? { backgroundColor: band.hex_color }
                            : {
                                backgroundImage:
                                  "repeating-linear-gradient(90deg, transparent 0, transparent 4px, rgba(113, 113, 122, 0.14) 4px, rgba(113, 113, 122, 0.14) 5px)",
                              }
                        }
                      />
                    );
                  },
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm border border-zinc-200 bg-zinc-100" />
            Unlogged
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm border-y-2 border-zinc-900/50 bg-zinc-300" />
            Row knitted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-sm border-y border-white/70 bg-zinc-300" />
            Queued to knit
          </span>
        </div>
      </section>

      <section
        id="temperature-logger"
        aria-labelledby="temperature-logger-heading"
        className="scroll-mt-24 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="temperature-logger-heading"
              className="font-serif text-2xl font-medium tracking-tight"
            >
              Daily Temperature Log
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Log a temperature, match its yarn, and track each row.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 p-1">
            <button
              type="button"
              onClick={() => selectDate(moveDate(selectedDate, -1))}
              disabled={selectedDate <= selectedDateStart}
              aria-label="Previous day"
              className="rounded-full p-1.5 text-zinc-600 hover:bg-white disabled:opacity-30"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
            </button>
            <input
              type="date"
              min={selectedDateStart}
              max={selectedDateEnd}
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value) selectDate(event.target.value);
              }}
              aria-label="Select a 2027 date"
              className="bg-transparent px-1 text-xs text-zinc-800 outline-none"
            />
            <button
              type="button"
              onClick={() => selectDate(moveDate(selectedDate, 1))}
              disabled={selectedDate >= selectedDateEnd}
              aria-label="Next day"
              className="rounded-full p-1.5 text-zinc-600 hover:bg-white disabled:opacity-30"
            >
              <ArrowRight className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>

        <form onSubmit={(event) => void saveDay(event)} className="space-y-5">
          <p className="font-mono text-[10px] tracking-[0.16em] text-zinc-500 uppercase">
            {displayDate(selectedDate, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <span className="mb-1 block text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                Temperature · Fahrenheit
              </span>
              <span className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={fahrenheitText}
                  onChange={(event) => changeFahrenheit(event.target.value)}
                  placeholder="e.g. 42 or -4"
                  aria-label="Temperature in Fahrenheit"
                  className="w-full bg-transparent text-xl font-medium text-zinc-900 outline-none placeholder:text-sm placeholder:font-normal placeholder:text-zinc-400"
                />
                <span className="font-serif text-lg text-zinc-500">°F</span>
              </span>
              {parsedCelsius !== null ? (
                <span className="mt-1 block text-xs text-zinc-500">
                  {formatTemperature(parsedCelsius, "C")}
                </span>
              ) : null}
            </label>
            <label className="block rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <span className="mb-1 block text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                Temperature · Celsius
              </span>
              <span className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={celsiusText}
                  onChange={(event) => changeCelsius(event.target.value)}
                  placeholder="e.g. 5.6 or -20"
                  aria-label="Temperature in Celsius"
                  className="w-full bg-transparent text-xl font-medium text-zinc-900 outline-none placeholder:text-sm placeholder:font-normal placeholder:text-zinc-400"
                />
                <span className="font-serif text-lg text-zinc-500">°C</span>
              </span>
              {parsedFahrenheit !== null ? (
                <span className="mt-1 block text-xs text-zinc-500">
                  {formatTemperature(parsedFahrenheit, "F")}
                </span>
              ) : null}
            </label>
          </div>

          {matchedBand ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <span
                aria-hidden
                className="size-12 shrink-0 rounded-xl border border-black/10 shadow-inner"
                style={{ backgroundColor: matchedBand.hex_color }}
              />
              <div className="min-w-0 flex-1">
                <p className="font-serif text-lg font-medium">
                  Use Yarn: {matchedBand.yarn_name}
                </p>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {formatTemperatureBandRange(matchedBand, "F")} ·{" "}
                  {formatTemperatureBandRange(matchedBand, "C")}
                  {matchedBand.brand ? ` · ${matchedBand.brand}` : ""}
                </p>
              </div>
            </div>
          ) : parsedFahrenheit !== null ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              No yarn color covers this temperature yet. Add or adjust a band in
              the color key.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={isKnitted}
                onChange={(event) => setIsKnitted(event.target.checked)}
                className="size-4 accent-zinc-900"
              />
              Row Knitted <Check className="size-3.5 text-emerald-700" aria-hidden />
            </label>
            <label className="min-w-[220px] flex-1">
              <span className="sr-only">Optional day note</span>
              <input
                value={dayNote}
                onChange={(event) => setDayNote(event.target.value)}
                placeholder="Optional note for this day..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={savingDay || parsedFahrenheit === null || parsedCelsius === null}
              className="rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40"
            >
              {savingDay ? "Saving…" : selectedDay ? "Save Day" : "Log Day"}
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="monthly-calendar-heading">
        <div className="mb-4">
          <h2
            id="monthly-calendar-heading"
            className="font-serif text-2xl font-medium tracking-tight"
          >
            2027 Calendar
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Choose any date to review or update its temperature row.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MONTHS.map((month, monthIndex) => (
            <article
              key={month}
              className="rounded-xl border border-zinc-200 bg-white p-3"
            >
              <h3 className="mb-2 font-serif text-base font-medium">{month}</h3>
              <div className="mb-1 grid grid-cols-7 text-center text-[9px] text-zinc-400">
                {["S", "M", "T", "W", "T", "F", "S"].map((weekday, index) => (
                  <span key={`${weekday}-${index}`}>{weekday}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {Array.from(
                  { length: new Date(Date.UTC(YEAR, monthIndex, 1)).getUTCDay() },
                  (_, index) => (
                    <span key={`blank-${index}`} aria-hidden />
                  ),
                )}
                {renderMonthDays(monthIndex)}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
