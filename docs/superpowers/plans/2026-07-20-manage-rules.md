# Manage Rules Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working Manage Rules options page with create/edit/delete/enable/reorder/duplicate, backed by a per-day schedule data model and pure enforcement helpers.

**Architecture:** Vanilla TypeScript options UI on top of `chrome.storage.local`. Shared pure modules (`schedule`, `matching`, storage migration) own the rule contract; `rules-list` and `rule-form` own DOM. Background redirect engine stays a stub and only consumes the new types.

**Tech Stack:** Chrome MV3, TypeScript, Vite + `@crxjs/vite-plugin`, Vitest (node), no UI framework.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-20-manage-rules-design.md`
- Empty schedule (no day with windows or a limit) ⇒ always redirect when matched
- Schedule present but today unconfigured ⇒ redirect
- Limits only (no windows) ⇒ whole day allowed until budget used
- Same-day windows only (`start` < `end`, local `HH:mm`)
- Import / Export / Organize / Help are toolbar stubs only
- No React; no `chrome.storage.sync`; no background engine implementation this pass
- Keep existing light/dark CSS tokens and green accent
- Tests live next to source as `*.test.ts`; exclude them from `tsc` emit
- Commit after each task

## File Structure

| File | Responsibility |
|------|----------------|
| `src/types.ts` | `DayOfWeek`, `TimeWindow`, `DaySchedule`, `LimitRule`, usage/settings |
| `src/shared/schedule.ts` | Pure schedule / redirect decision helpers + summary text |
| `src/shared/schedule.test.ts` | Schedule helper tests |
| `src/shared/matching.ts` | URL match-pattern helper |
| `src/shared/matching.test.ts` | Matching tests |
| `src/shared/migrate.ts` | Legacy rule → new shape |
| `src/shared/migrate.test.ts` | Migration tests |
| `src/shared/storage.ts` | Load/save + migrate on read |
| `src/options/index.html` | Manage Rules markup + modal shell |
| `src/options/styles.css` | List/toolbar/modal styles |
| `src/options/rule-form.ts` | Create/edit modal logic |
| `src/options/rules-list.ts` | List render + per-rule / toolbar actions |
| `src/options/main.ts` | Boot, wiring, storage listener, page error |
| `tsconfig.json` | Exclude `**/*.test.ts` from emit |

---

### Task 1: Update types and tsconfig

**Files:**
- Modify: `src/types.ts`
- Modify: `tsconfig.json`
- Modify: `src/background/service-worker.ts` (only if it references removed fields — keep compiling)

**Interfaces:**
- Consumes: none
- Produces: `TimeWindow`, `DaySchedule`, `LimitRule` with `schedule` (no `limitMinutes` / `daysOfWeek` on `LimitRule`)

- [ ] **Step 1: Replace `src/types.ts` with the new model**

```ts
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
```

- [ ] **Step 2: Exclude tests from `tsc` emit in `tsconfig.json`**

Add:

```json
"exclude": ["src/**/*.test.ts"]
```

Keep `"include": ["src"]` and existing `compilerOptions`.

- [ ] **Step 3: Fix any immediate type breakages in `src/background/service-worker.ts` and `src/options/main.ts`**

Do not implement UI yet. If `main.ts` still maps `rule.limitMinutes`, temporarily change the list line to use `rule.name` only so `npm run build` typechecks:

```ts
item.textContent = rule.name;
```

- [ ] **Step 4: Verify typecheck**

Run: `npx tsc --noEmit`
Expected: exit 0

- [ ] **Step 5: Commit**

```bash
git add src/types.ts tsconfig.json src/options/main.ts src/background/service-worker.ts
git commit -m "feat: adopt per-day schedule rule types"
```

---

### Task 2: Schedule helpers (TDD)

**Files:**
- Create: `src/shared/schedule.ts`
- Create: `src/shared/schedule.test.ts`

**Interfaces:**
- Consumes: `LimitRule`, `DayOfWeek`, `DaySchedule`, `TimeWindow` from `../types`
- Produces:
  - `isDayConfigured(day: DaySchedule | undefined): boolean`
  - `hasSchedule(rule: LimitRule): boolean`
  - `parseHhMm(value: string): number | null` — minutes from midnight, or null if invalid
  - `isWithinWindows(windows: TimeWindow[], now: Date): boolean` — true if `windows` empty (whole day) or `now` in any window
  - `limitForDay(rule: LimitRule, day: DayOfWeek): number | null`
  - `shouldRedirect(rule: LimitRule, now: Date, usedMsToday: number): boolean`
  - `summarizeSchedule(rule: LimitRule): string`

- [ ] **Step 1: Write failing tests in `src/shared/schedule.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import type { LimitRule } from "../types";
import {
  hasSchedule,
  isDayConfigured,
  isWithinWindows,
  shouldRedirect,
  summarizeSchedule,
} from "./schedule";

function rule(partial: Partial<LimitRule> & Pick<LimitRule, "schedule">): LimitRule {
  return {
    id: "r1",
    name: "Test",
    enabled: true,
    urlPatterns: ["https://example.com/*"],
    redirectUrl: "https://example.org/",
    ...partial,
  };
}

describe("isDayConfigured", () => {
  it("is false for undefined or empty day", () => {
    expect(isDayConfigured(undefined)).toBe(false);
    expect(isDayConfigured({ windows: [], limitMinutes: null })).toBe(false);
  });
  it("is true when limit or windows exist", () => {
    expect(isDayConfigured({ windows: [], limitMinutes: 30 })).toBe(true);
    expect(
      isDayConfigured({ windows: [{ start: "09:00", end: "17:00" }], limitMinutes: null }),
    ).toBe(true);
  });
});

describe("hasSchedule", () => {
  it("is false when no day is configured", () => {
    expect(hasSchedule(rule({ schedule: {} }))).toBe(false);
  });
  it("is true when any day is configured", () => {
    expect(
      hasSchedule(rule({ schedule: { 1: { windows: [], limitMinutes: 10 } } })),
    ).toBe(true);
  });
});

describe("isWithinWindows", () => {
  const mondayMorning = new Date(2026, 6, 20, 10, 0, 0); // Mon Jul 20 2026 10:00
  it("treats empty windows as whole day", () => {
    expect(isWithinWindows([], mondayMorning)).toBe(true);
  });
  it("detects inside and outside a window", () => {
    const windows = [{ start: "09:00", end: "12:00" }];
    expect(isWithinWindows(windows, mondayMorning)).toBe(true);
    expect(isWithinWindows(windows, new Date(2026, 6, 20, 13, 0, 0))).toBe(false);
  });
});

describe("shouldRedirect", () => {
  const monday = new Date(2026, 6, 20, 10, 0, 0); // Monday

  it("always redirects when schedule is empty", () => {
    expect(shouldRedirect(rule({ schedule: {} }), monday, 0)).toBe(true);
  });

  it("redirects on unconfigured weekdays when other days exist", () => {
    const r = rule({ schedule: { 2: { windows: [], limitMinutes: 30 } } }); // Tuesday only
    expect(shouldRedirect(r, monday, 0)).toBe(true);
  });

  it("allows whole day with limit until budget is used", () => {
    const r = rule({ schedule: { 1: { windows: [], limitMinutes: 30 } } }); // Monday
    expect(shouldRedirect(r, monday, 0)).toBe(false);
    expect(shouldRedirect(r, monday, 30 * 60 * 1000)).toBe(true);
  });

  it("redirects outside windows and allows inside until limit", () => {
    const r = rule({
      schedule: {
        1: { windows: [{ start: "09:00", end: "12:00" }], limitMinutes: 15 },
      },
    });
    expect(shouldRedirect(r, new Date(2026, 6, 20, 8, 0, 0), 0)).toBe(true);
    expect(shouldRedirect(r, monday, 0)).toBe(false);
    expect(shouldRedirect(r, monday, 15 * 60 * 1000)).toBe(true);
  });

  it("allows in window with no limit", () => {
    const r = rule({
      schedule: {
        1: { windows: [{ start: "09:00", end: "12:00" }], limitMinutes: null },
      },
    });
    expect(shouldRedirect(r, monday, 999999)).toBe(false);
  });
});

describe("summarizeSchedule", () => {
  it("says Always redirect for empty schedule", () => {
    expect(summarizeSchedule(rule({ schedule: {} }))).toBe("Always redirect");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/shared/schedule.test.ts`
Expected: FAIL (cannot find module `./schedule` or exports missing)

- [ ] **Step 3: Implement `src/shared/schedule.ts`**

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/shared/schedule.test.ts`
Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add src/shared/schedule.ts src/shared/schedule.test.ts
git commit -m "feat: add schedule enforcement helpers"
```

---

### Task 3: URL matching helper (TDD)

**Files:**
- Create: `src/shared/matching.ts`
- Create: `src/shared/matching.test.ts`

**Interfaces:**
- Consumes: none beyond strings
- Produces: `urlMatchesPattern(url: string, pattern: string): boolean`, `urlMatchesAny(url: string, patterns: string[]): boolean`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { urlMatchesAny, urlMatchesPattern } from "./matching";

describe("urlMatchesPattern", () => {
  it("matches wildcard paths", () => {
    expect(
      urlMatchesPattern("https://www.youtube.com/watch?v=1", "https://www.youtube.com/*"),
    ).toBe(true);
    expect(urlMatchesPattern("https://example.com/", "https://www.youtube.com/*")).toBe(
      false,
    );
  });

  it("matches host wildcards", () => {
    expect(urlMatchesPattern("https://foo.reddit.com/r/x", "https://*.reddit.com/*")).toBe(
      true,
    );
  });
});

describe("urlMatchesAny", () => {
  it("returns true if any pattern matches", () => {
    expect(
      urlMatchesAny("https://a.com/x", ["https://b.com/*", "https://a.com/*"]),
    ).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `npm test -- src/shared/matching.test.ts`

- [ ] **Step 3: Implement `src/shared/matching.ts`**

```ts
function patternToRegExp(pattern: string): RegExp {
  let i = 0;
  let out = "^";
  while (i < pattern.length) {
    const ch = pattern[i]!;
    if (ch === "*") {
      out += ".*";
      i += 1;
      continue;
    }
    out += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    i += 1;
  }
  out += "$";
  return new RegExp(out);
}

export function urlMatchesPattern(url: string, pattern: string): boolean {
  try {
    return patternToRegExp(pattern).test(url);
  } catch {
    return false;
  }
}

export function urlMatchesAny(url: string, patterns: string[]): boolean {
  return patterns.some((p) => urlMatchesPattern(url, p));
}
```

Note: escape non-`*` characters individually — the loop above escapes each non-star char. Prefer this clearer version in the real file:

```ts
function patternToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${escaped}$`);
}
```

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm test -- src/shared/matching.test.ts`

- [ ] **Step 5: Commit**

```bash
git add src/shared/matching.ts src/shared/matching.test.ts
git commit -m "feat: add URL match-pattern helper"
```

---

### Task 4: Legacy migration + storage read path (TDD)

**Files:**
- Create: `src/shared/migrate.ts`
- Create: `src/shared/migrate.test.ts`
- Modify: `src/shared/storage.ts`

**Interfaces:**
- Consumes: new `LimitRule` types; legacy shape `{ limitMinutes, daysOfWeek, ... }`
- Produces:
  - `migrateRule(raw: unknown): LimitRule`
  - `migrateSettings(raw: unknown): { settings: ExtensionSettings; didMigrate: boolean }`
  - `getSettings()` migrates and persists when `didMigrate`

- [ ] **Step 1: Write failing migration tests**

```ts
import { describe, expect, it } from "vitest";
import { migrateRule, migrateSettings } from "./migrate";

describe("migrateRule", () => {
  it("passes through already-migrated rules", () => {
    const rule = {
      id: "a",
      name: "n",
      enabled: true,
      urlPatterns: ["https://a.com/*"],
      redirectUrl: "https://b.com/",
      schedule: { 1: { windows: [], limitMinutes: 20 } },
    };
    expect(migrateRule(rule)).toEqual(rule);
  });

  it("maps legacy limitMinutes + daysOfWeek", () => {
    const legacy = {
      id: "a",
      name: "n",
      enabled: true,
      urlPatterns: ["https://a.com/*"],
      redirectUrl: "https://b.com/",
      limitMinutes: 45,
      daysOfWeek: [1, 2],
    };
    const migrated = migrateRule(legacy);
    expect(migrated.schedule).toEqual({
      1: { windows: [], limitMinutes: 45 },
      2: { windows: [], limitMinutes: 45 },
    });
    expect("limitMinutes" in migrated).toBe(false);
    expect("daysOfWeek" in migrated).toBe(false);
  });

  it("maps empty daysOfWeek to all seven days", () => {
    const legacy = {
      id: "a",
      name: "n",
      enabled: true,
      urlPatterns: ["https://a.com/*"],
      redirectUrl: "https://b.com/",
      limitMinutes: 10,
      daysOfWeek: [],
    };
    const migrated = migrateRule(legacy);
    expect(Object.keys(migrated.schedule)).toHaveLength(7);
  });
});

describe("migrateSettings", () => {
  it("flags migration when any rule is legacy", () => {
    const { didMigrate, settings } = migrateSettings({
      rules: [
        {
          id: "a",
          name: "n",
          enabled: true,
          urlPatterns: ["https://a.com/*"],
          redirectUrl: "https://b.com/",
          limitMinutes: 5,
          daysOfWeek: [0],
        },
      ],
      usage: [],
    });
    expect(didMigrate).toBe(true);
    expect(settings.rules[0]?.schedule[0]?.limitMinutes).toBe(5);
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `npm test -- src/shared/migrate.test.ts`

- [ ] **Step 3: Implement `src/shared/migrate.ts`**

```ts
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
```

- [ ] **Step 4: Update `src/shared/storage.ts` to migrate on read**

```ts
import type { ExtensionSettings, LimitRule, UsageEntry } from "../types";
import { migrateSettings } from "./migrate";

const STORAGE_KEY = "settings";

const DEFAULT_SETTINGS: ExtensionSettings = {
  rules: [],
  usage: [],
};

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const stored = result[STORAGE_KEY];
  if (stored == null) return { ...DEFAULT_SETTINGS, rules: [], usage: [] };

  const { settings, didMigrate } = migrateSettings(stored);
  if (didMigrate) {
    await chrome.storage.local.set({ [STORAGE_KEY]: settings });
  }
  return settings;
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: settings });
}

export async function getRules(): Promise<LimitRule[]> {
  const settings = await getSettings();
  return settings.rules;
}

export async function saveRules(rules: LimitRule[]): Promise<void> {
  const settings = await getSettings();
  await saveSettings({ ...settings, rules });
}

export async function getUsage(): Promise<UsageEntry[]> {
  const settings = await getSettings();
  return settings.usage;
}

export async function saveUsage(usage: UsageEntry[]): Promise<void> {
  const settings = await getSettings();
  await saveSettings({ ...settings, usage });
}
```

- [ ] **Step 5: Run migration tests — expect PASS**

Run: `npm test -- src/shared/migrate.test.ts`

- [ ] **Step 6: Commit**

```bash
git add src/shared/migrate.ts src/shared/migrate.test.ts src/shared/storage.ts
git commit -m "feat: migrate legacy rules on storage read"
```

---

### Task 5: Options page shell (HTML + CSS)

**Files:**
- Modify: `src/options/index.html`
- Modify: `src/options/styles.css`

**Interfaces:**
- Consumes: none
- Produces: DOM ids used by later tasks: `page-error`, `toolbar`, `btn-create`, `btn-import`, `btn-export`, `btn-organize`, `btn-help`, `empty-state`, `btn-empty-create`, `rules-list`, `rule-dialog`, `rule-form`, `form-error`, `field-name`, `field-redirect`, `field-enabled`, `patterns-list`, `btn-add-pattern`, `schedule-list`, `btn-cancel`, `btn-save`

- [ ] **Step 1: Replace `src/options/index.html` body content**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Manage Rules — Site Time Limits</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <main>
      <header class="page-header">
        <h1>Site Time Limits</h1>
        <p class="lede">
          Manage rules that restrict site sets and redirect when access is blocked
          or a daily limit is used up.
        </p>
      </header>

      <p id="page-error" class="page-error" hidden></p>

      <div id="toolbar" class="toolbar" role="toolbar" aria-label="Rule actions">
        <button type="button" id="btn-create">Create new rule</button>
        <button type="button" id="btn-import" data-stub="Import">Import</button>
        <button type="button" id="btn-export" data-stub="Export">Export</button>
        <button type="button" id="btn-organize" data-stub="Organize">Organize</button>
        <button type="button" id="btn-help" data-stub="Help">Help</button>
      </div>

      <section id="rules-section" aria-label="Rules">
        <div id="empty-state" class="empty" hidden>
          <p>No rules yet.</p>
          <button type="button" id="btn-empty-create">Create new rule</button>
        </div>
        <ul id="rules-list" class="rules-list"></ul>
      </section>
    </main>

    <dialog id="rule-dialog">
      <form id="rule-form" method="dialog" novalidate>
        <h2 id="dialog-title">Create rule</h2>
        <p class="form-hint">
          With no schedule, matching sites always redirect. Add per-day limits
          and/or time windows to allow access.
        </p>
        <p id="form-error" class="form-error" hidden></p>

        <label class="field">
          <span>Name</span>
          <input id="field-name" name="name" type="text" required autocomplete="off" />
        </label>

        <fieldset class="field">
          <legend>URL patterns</legend>
          <p class="field-help">Use <code>*</code> as a wildcard, e.g. <code>https://www.youtube.com/*</code></p>
          <div id="patterns-list"></div>
          <button type="button" id="btn-add-pattern">Add pattern</button>
        </fieldset>

        <label class="field">
          <span>Redirect URL</span>
          <input id="field-redirect" name="redirectUrl" type="url" required placeholder="https://" />
        </label>

        <fieldset class="field">
          <legend>Weekly schedule</legend>
          <div id="schedule-list"></div>
        </fieldset>

        <label class="field checkbox-field">
          <input id="field-enabled" name="enabled" type="checkbox" checked />
          <span>Enabled</span>
        </label>

        <div class="dialog-actions">
          <button type="button" id="btn-cancel" value="cancel">Cancel</button>
          <button type="submit" id="btn-save">Save</button>
        </div>
      </form>
    </dialog>

    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Extend `src/options/styles.css`** for toolbar, rule cards, action row, dialog, schedule rows

Keep existing `:root` tokens. Add at minimum:

```css
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.page-error,
.form-error {
  color: #b42318;
  background: color-mix(in srgb, #b42318 12%, var(--card));
  border: 1px solid color-mix(in srgb, #b42318 35%, var(--border));
  padding: 0.75rem 1rem;
  border-radius: 8px;
}

.rules-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--card);
}

.rule-card {
  padding: 1rem 1.1rem;
  border-bottom: 1px solid var(--border);
}

.rule-card:last-child {
  border-bottom: none;
}

.rule-card.disabled {
  opacity: 0.65;
}

.rule-card h3 {
  margin: 0 0 0.5rem;
  font-size: 1.05rem;
}

.rule-meta {
  margin: 0;
  padding-left: 1.1rem;
  color: var(--fg);
  line-height: 1.45;
}

.rule-meta dt {
  font-weight: 600;
  display: run-in;
}

.rule-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.85rem;
}

.rule-actions .btn-edit {
  color: var(--accent);
}

.rule-actions .btn-delete {
  background: #b42318;
  border-color: #b42318;
  color: #fff;
}

dialog {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--fg);
  padding: 0;
  max-width: min(40rem, calc(100vw - 2rem));
  width: 100%;
}

dialog::backdrop {
  background: rgb(0 0 0 / 0.45);
}

#rule-form {
  padding: 1.25rem 1.35rem 1.35rem;
  display: grid;
  gap: 0.9rem;
}

.field {
  display: grid;
  gap: 0.35rem;
}

.field input[type="text"],
.field input[type="url"],
.field input[type="number"],
.field input[type="time"] {
  font: inherit;
  padding: 0.45rem 0.6rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  color: var(--fg);
}

.checkbox-field {
  grid-auto-flow: column;
  justify-content: start;
  align-items: center;
  gap: 0.5rem;
}

.day-row {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.65rem 0.75rem;
  margin-bottom: 0.5rem;
}

.day-row h4 {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
}

.window-row,
.pattern-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  margin-top: 0.35rem;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.form-hint,
.field-help {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.4;
}
```

Widen `main` slightly: `max-width: 48rem`.

- [ ] **Step 3: Smoke-check build**

Run: `npm run build`
Expected: succeeds (options page may still be stubby in JS)

- [ ] **Step 4: Commit**

```bash
git add src/options/index.html src/options/styles.css
git commit -m "feat: scaffold manage-rules options layout"
```

---

### Task 6: Rule form module

**Files:**
- Create: `src/options/rule-form.ts`

**Interfaces:**
- Consumes: `LimitRule`, `DayOfWeek`, `DaySchedule` from types; `parseHhMm` from `../shared/schedule`
- Produces:
  - `openCreateRuleDialog(): Promise<LimitRule | null>`
  - `openEditRuleDialog(rule: LimitRule): Promise<LimitRule | null>`
  - Returns `null` on cancel; returns a complete `LimitRule` on save (caller assigns id for create if needed — form generates id for create via `crypto.randomUUID()`)

- [ ] **Step 1: Implement `src/options/rule-form.ts`**

Key behaviors to include in the file:

1. Cache dialog/form elements; throw if missing.
2. `renderPatternRows(patterns: string[])` — each row: text input + Remove; always keep ≥1 row.
3. `renderScheduleEditor(schedule)` — 7 day blocks (Sun–Sat). Each has:
   - number input `Limit (minutes)` empty = null
   - list of window rows (`input type="time"` start/end) + Add window / Remove
4. `readForm(): { rule?: LimitRule; error?: string }`
   - Validate name non-empty
   - Collect non-empty patterns; error if none
   - `new URL(redirect)` must succeed (try/catch)
   - For each day: if limit string empty and no windows → omit day
   - If limit present: `Number` finite ≥ 0
   - Each window: `parseHhMm` both; start < end
   - Build `schedule` omitting empty days
5. `openDialog(initial: LimitRule | null): Promise<LimitRule | null>`
   - Set title Create vs Edit
   - Populate fields from `initial` or defaults (`enabled: true`, one empty pattern, empty schedule)
   - `dialog.showModal()`
   - On Cancel / Escape / backdrop: resolve `null`
   - On submit: prevent default dialog close on error; show `#form-error`; on success `dialog.close()` and resolve rule

Use `method="dialog"` carefully: prefer `form.addEventListener("submit", (e) => { e.preventDefault(); ... })` and close manually so validation can block.

Default new rule:

```ts
{
  id: crypto.randomUUID(),
  name: "",
  enabled: true,
  urlPatterns: [""],
  redirectUrl: "",
  schedule: {},
}
```

(Strip empty patterns on successful read.)

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: exit 0

- [ ] **Step 3: Commit**

```bash
git add src/options/rule-form.ts
git commit -m "feat: add create/edit rule dialog"
```

---

### Task 7: Rules list + mutations

**Files:**
- Create: `src/options/rules-list.ts`

**Interfaces:**
- Consumes: `getRules`, `saveRules` from storage; `summarizeSchedule` from schedule; `openCreateRuleDialog`, `openEditRuleDialog` from rule-form
- Produces:
  - `renderRulesList(rules: LimitRule[]): void`
  - `bindRulesList(options: { onError: (message: string) => void; refresh: () => Promise<void> }): void`

- [ ] **Step 1: Implement `src/options/rules-list.ts`**

`renderRulesList`:

- If `rules.length === 0`: show `#empty-state`, clear `#rules-list`
- Else: hide empty state; for each rule build `<li class="rule-card">` with:
  - `h3` name (+ “ (disabled)” visually via class when `!enabled`)
  - details: Sites (patterns joined), Redirect to, Schedule (`summarizeSchedule`)
  - actions: Enable/Disable, Edit, Delete, ▲, ▼, Duplicate
  - `data-id={rule.id}` on card

`bindRulesList`:

- `#btn-create` and `#btn-empty-create` → `openCreateRuleDialog`; on result, `saveRules([...rules, result])` then `refresh()`
- Stub buttons (`[data-stub]`) → `alert(`${name} — coming soon`)`
- Event delegation on `#rules-list` for buttons:
  - **toggle:** flip `enabled`, save
  - **edit:** `openEditRuleDialog`; replace rule by id; save
  - **delete:** `confirm("Delete this rule?")` then filter out; save
  - **up / down:** swap indices; save
  - **duplicate:** clone with `crypto.randomUUID()`, name `${name} (copy)`, insert after original; save
- Wrap saves in try/catch → `onError(...)`

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: exit 0

- [ ] **Step 3: Commit**

```bash
git add src/options/rules-list.ts
git commit -m "feat: render manage-rules list and actions"
```

---

### Task 8: Wire options `main.ts`

**Files:**
- Modify: `src/options/main.ts`

**Interfaces:**
- Consumes: `getRules` from storage; `bindRulesList`, `renderRulesList` from rules-list
- Produces: page boot

- [ ] **Step 1: Replace `src/options/main.ts`**

```ts
import { getRules } from "../shared/storage";
import { bindRulesList, renderRulesList } from "./rules-list";

const pageError = document.getElementById("page-error");

function showError(message: string): void {
  if (!pageError) return;
  pageError.hidden = !message;
  pageError.textContent = message;
}

async function refresh(): Promise<void> {
  try {
    const rules = await getRules();
    renderRulesList(rules);
    showError("");
  } catch (err) {
    showError(err instanceof Error ? err.message : "Failed to load rules");
  }
}

bindRulesList({ onError: showError, refresh });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    void refresh();
  }
});

void refresh();
```

Ensure `rules-list` exports both functions and does not call `refresh` before bind.

- [ ] **Step 2: Run unit tests + build**

Run: `npm test && npm run build`
Expected: all tests PASS; build succeeds

- [ ] **Step 3: Commit**

```bash
git add src/options/main.ts
git commit -m "feat: wire manage-rules options page"
```

---

### Task 9: Manual verification checklist

**Files:** none (manual)

- [ ] **Step 1: Load extension**

Run: `npm run build`  
Load unpacked `dist/` at `chrome://extensions`.

- [ ] **Step 2: Exercise UI**

Open options page and verify:

1. Empty state + Create works
2. Save rule with patterns + redirect, no schedule → card shows **Always redirect**
3. Edit: add Monday limit 30, no windows → summary mentions Mon / 30 min
4. Add Tuesday window 09:00–17:00 → appears in summary
5. Disable / Enable toggles card state and persists after reload
6. Duplicate creates “(copy)”
7. Reorder up/down persists
8. Delete confirms and removes
9. Import/Export/Organize/Help show coming-soon stub
10. Popup still opens and shows active rule count

- [ ] **Step 3: Commit any UI polish fixes** (only if fixes were needed)

```bash
git add -A
git commit -m "fix: polish manage-rules UI from manual pass"
```

If nothing changed, skip commit.

---

## Spec coverage (self-review)

| Spec requirement | Task |
|------------------|------|
| Per-day `schedule` model | Task 1 |
| Enforcement helpers | Task 2 |
| Matching helper | Task 3 |
| Legacy migration on read | Task 4 |
| Toolbar + list layout | Task 5–7 |
| Create/Edit modal fields + validation | Task 6 |
| Enable/Disable/Edit/Delete/Reorder/Duplicate | Task 7 |
| Stub Import/Export/Organize/Help | Task 7 |
| Storage persistence + refresh | Task 4, 8 |
| Schedule unit tests | Task 2, 4 |
| Engine out of scope | No background task (intentional) |

## Placeholder scan

No TBD / “implement later” steps remain; each code step includes concrete code or exact behavior.

## Type consistency

- `LimitRule.schedule: Partial<Record<DayOfWeek, DaySchedule>>`
- `DaySchedule.limitMinutes: number | null`
- `shouldRedirect(rule, now, usedMsToday)`
- Dialog APIs return `LimitRule | null`
- Storage still exports `getRules` / `saveRules`
