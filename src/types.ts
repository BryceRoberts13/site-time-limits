/** Day of week: 0 = Sunday … 6 = Saturday (matches Date.getDay()). */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface TimeWindow {
  /** Local time "HH:mm" (24h). */
  start: string;
  /** Local time "HH:mm" (24h). Must be > start (same-day windows only). */
  end: string;
}

export interface DaySchedule {
  /** Empty means the whole day is allowed for this day entry. */
  windows: TimeWindow[];
  /** null means no minute cap that day. */
  limitMinutes: number | null;
}

/**
 * When matched and enabled: empty schedule ⇒ always redirect.
 * See docs/superpowers/specs/2026-07-20-manage-rules-design.md.
 */
export interface LimitRule {
  id: string;
  name: string;
  enabled: boolean;
  urlPatterns: string[];
  redirectUrl: string;
  schedule: Partial<Record<DayOfWeek, DaySchedule>>;
}

export interface UsageEntry {
  ruleId: string;
  /** YYYY-MM-DD in local time. */
  date: string;
  usedMs: number;
}

export interface ExtensionSettings {
  rules: LimitRule[];
  usage: UsageEntry[];
}
