import type { DayOfWeek, DaySchedule, LimitRule, TimeWindow } from "../types";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function isDayConfigured(day: DaySchedule | undefined): boolean {
  if (!day) return false;
  return day.limitMinutes != null || day.windows.length > 0;
}

export function hasSchedule(rule: LimitRule): boolean {
  return (Object.keys(rule.schedule) as unknown as DayOfWeek[]).some((d) =>
    isDayConfigured(rule.schedule[d]),
  );
}

export function parseHhMm(value: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function isWithinWindows(windows: TimeWindow[], now: Date): boolean {
  if (windows.length === 0) return true;
  const mins = now.getHours() * 60 + now.getMinutes();
  return windows.some((w) => {
    const start = parseHhMm(w.start);
    const end = parseHhMm(w.end);
    if (start == null || end == null) return false;
    return mins >= start && mins < end;
  });
}

export function limitForDay(rule: LimitRule, day: DayOfWeek): number | null {
  const entry = rule.schedule[day];
  return entry?.limitMinutes ?? null;
}

export function shouldRedirect(
  rule: LimitRule,
  now: Date,
  usedMsToday: number,
): boolean {
  if (!hasSchedule(rule)) return true;

  const day = now.getDay() as DayOfWeek;
  const entry = rule.schedule[day];
  if (!isDayConfigured(entry)) return true;

  if (!isWithinWindows(entry!.windows, now)) return true;

  if (entry!.limitMinutes != null && usedMsToday >= entry!.limitMinutes * 60 * 1000) {
    return true;
  }
  return false;
}

export function summarizeSchedule(rule: LimitRule): string {
  if (!hasSchedule(rule)) return "Always redirect";

  const parts: string[] = [];
  for (let d = 0; d <= 6; d++) {
    const day = d as DayOfWeek;
    const entry = rule.schedule[day];
    if (!isDayConfigured(entry)) continue;
    const windows =
      entry!.windows.length === 0
        ? "all day"
        : entry!.windows.map((w) => `${w.start}–${w.end}`).join(", ");
    const limit =
      entry!.limitMinutes == null ? "no limit" : `${entry!.limitMinutes} min`;
    parts.push(`${DAY_LABELS[day]} ${windows} · ${limit}`);
  }
  return parts.join("; ") || "Always redirect";
}
