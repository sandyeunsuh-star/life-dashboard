const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getKstMondayDateString(date: Date): string {
  const kstDate = new Date(date.getTime() + KST_OFFSET_MS);
  const day = kstDate.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const monday = new Date(
    Date.UTC(
      kstDate.getUTCFullYear(),
      kstDate.getUTCMonth(),
      kstDate.getUTCDate() - daysSinceMonday,
    ),
  );
  return monday.toISOString().slice(0, 10);
}

export function addKstWeeks(weekStart: string, weeks: number): string {
  const date = new Date(`${weekStart}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

export function getKstWeekBounds(weekStart: string) {
  const start = new Date(`${weekStart}T00:00:00+09:00`);
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + 7 * DAY_MS).toISOString(),
  };
}

export function formatKstWeekRange(weekStart: string): string {
  const monday = new Date(`${weekStart}T00:00:00Z`);
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  const formatDay = (date: Date) =>
    `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
  return `${formatDay(monday)} – ${formatDay(sunday)}`;
}
