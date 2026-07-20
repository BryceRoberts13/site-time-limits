import type { DayOfWeek, ExtensionSettings, LimitRule } from "../types";

type LegacyRule = {
  id: string;
  name: string;
  enabled: boolean;
  urlPatterns: string[];
  redirectUrl: string;
  limitMinutes: number;
  daysOfWeek: DayOfWeek[];
};

function isLegacyRule(raw: unknown): raw is LegacyRule {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  return typeof r.limitMinutes === "number" && Array.isArray(r.daysOfWeek);
}

function isModernRule(raw: unknown): raw is LimitRule {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  return r.schedule != null && typeof r.schedule === "object";
}

export function migrateRule(raw: unknown): LimitRule {
  if (isModernRule(raw) && !isLegacyRule(raw)) {
    return {
      id: raw.id,
      name: raw.name,
      enabled: raw.enabled,
      urlPatterns: [...raw.urlPatterns],
      redirectUrl: raw.redirectUrl,
      schedule: { ...raw.schedule },
    };
  }
  if (!isLegacyRule(raw)) {
    throw new Error("Unrecognized rule shape");
  }
  const days: DayOfWeek[] =
    raw.daysOfWeek.length === 0
      ? [0, 1, 2, 3, 4, 5, 6]
      : (raw.daysOfWeek as DayOfWeek[]);
  const schedule: LimitRule["schedule"] = {};
  for (const d of days) {
    schedule[d] = { windows: [], limitMinutes: raw.limitMinutes };
  }
  return {
    id: raw.id,
    name: raw.name,
    enabled: raw.enabled,
    urlPatterns: [...raw.urlPatterns],
    redirectUrl: raw.redirectUrl,
    schedule,
  };
}

export function migrateSettings(raw: unknown): {
  settings: ExtensionSettings;
  didMigrate: boolean;
} {
  const base =
    raw && typeof raw === "object"
      ? (raw as Partial<ExtensionSettings>)
      : { rules: [], usage: [] };
  const rulesIn = Array.isArray(base.rules) ? base.rules : [];
  let didMigrate = false;
  const rules = rulesIn.map((r) => {
    if (isLegacyRule(r)) didMigrate = true;
    return migrateRule(r);
  });
  return {
    didMigrate,
    settings: {
      rules,
      usage: Array.isArray(base.usage) ? base.usage : [],
    },
  };
}
