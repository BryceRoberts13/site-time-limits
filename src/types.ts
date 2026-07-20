/** Day of week: 0 = Sunday … 6 = Saturday (matches Date.getDay()). */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * A programmable limit rule.
 * When any matched URL is active on an included day and usage exceeds
 * `limitMinutes`, navigations to matched URLs redirect to `redirectUrl`.
 */
export interface LimitRule {
  id: string;
  name: string;
  /** URL match patterns, e.g. "https://www.youtube.com/*" or "https://*.reddit.com/*". */
  urlPatterns: string[];
  /** Daily budget in minutes for this rule. */
  limitMinutes: number;
  /** Days the limit applies. Empty means every day. */
  daysOfWeek: DayOfWeek[];
  /** Where to send the user once the limit is exceeded. */
  redirectUrl: string;
  enabled: boolean;
}

/** Per-rule usage for a calendar day (local timezone). */
export interface UsageEntry {
  ruleId: string;
  /** YYYY-MM-DD in local time. */
  date: string;
  /** Accumulated active time in milliseconds. */
  usedMs: number;
}

export interface ExtensionSettings {
  rules: LimitRule[];
  usage: UsageEntry[];
}
