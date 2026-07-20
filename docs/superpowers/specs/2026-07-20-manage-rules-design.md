# Manage Rules Page Design

**Date:** 2026-07-20  
**Project:** Site Time Limits (Chrome MV3 extension)  
**Status:** Approved for planning

## Goal

Turn the stub options page into a full **Manage Rules** UI (Redirector-style list + actions) with working create/edit/delete/enable/reorder/duplicate. Import, Export, Organize, and Help appear in the toolbar but are stubbed for a later pass.

## Approach

Upgrade the existing vanilla TypeScript options page (`src/options`). Do not add a UI framework or a separate manage-rules entry point.

## Rule behavior (enforcement contract)

When a navigation matches an enabled rule’s URL patterns, decide whether to redirect to `redirectUrl`:

1. **No schedule configured** — the rule has no day with a minute limit or at least one time window → **always redirect**.
2. **Schedule configured, but today has no day entry** (or today’s entry has neither a limit nor windows) → **redirect** (no access that day).
3. **Inside an allowed range** (see below) → **do not redirect**, unless the day’s time limit is exhausted.
4. **Inside an allowed range but the day’s limit is used up** → **redirect**.
5. **Outside all allowed windows** (when today has windows) → **redirect**.

**Allowed range details:**

- If today has a **limit but no windows**: treat the whole local calendar day as allowed; only redirect after that day’s budget is used.
- If today has **windows** (with or without a limit): allow only inside those windows; redirect outside them; also redirect if in-window but the day’s budget is used up.

List order is priority: first matching enabled rule wins.

> Note: Implementing the background redirect engine is **out of scope** for the manage-rules UI pass, but types and pure schedule helpers must match this contract so the engine can plug in next.

## Data model

Replace the MVP `LimitRule` shape (`limitMinutes` + `daysOfWeek`) with a per-day schedule:

```ts
/** Day of week: 0 = Sunday … 6 = Saturday (matches Date.getDay()). */
type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

type TimeWindow = {
  /** Local time "HH:mm" (24h). */
  start: string;
  /** Local time "HH:mm" (24h). Must be > start (same-day windows only). */
  end: string;
};

type DaySchedule = {
  /** Active viewing windows. Empty means the whole day is allowed for that day entry. */
  windows: TimeWindow[];
  /** Daily budget in minutes. null means no minute cap that day. */
  limitMinutes: number | null;
};

interface LimitRule {
  id: string;
  name: string;
  enabled: boolean;
  /** Chrome-style URL match patterns, e.g. "https://www.youtube.com/*". */
  urlPatterns: string[];
  /** Where blocked / over-limit visits go. */
  redirectUrl: string;
  /**
   * Per-weekday schedule. If no day has windows or a limit,
   * matching visits always redirect.
   */
  schedule: Partial<Record<DayOfWeek, DaySchedule>>;
}
```

`ExtensionSettings` remains `{ rules: LimitRule[]; usage: UsageEntry[] }` with usage still keyed by `ruleId` + local `YYYY-MM-DD`.

A day counts as **configured** only if `limitMinutes != null` or `windows.length > 0`. Empty day objects should be omitted when saving.

### Migration

On load, if a stored rule still has legacy `limitMinutes` / `daysOfWeek`:

- For each day in `daysOfWeek` (or all seven days if the old empty `daysOfWeek` meant “every day”), create a `DaySchedule` with `windows: []` and `limitMinutes` set to the old value.
- Drop legacy fields after migration.
- Persist migrated settings back to storage.

## Manage Rules list UI

Layout language inspired by Redirector; visual tokens stay with the existing options page (light/dark + green accent).

**Toolbar**

| Action | Behavior |
|--------|----------|
| Create new rule | Opens create modal |
| Import | Stub (“Coming soon”) |
| Export | Stub |
| Organize | Stub |
| Help | Stub |

**Rule card contents**

- Name
- Sites: listed `urlPatterns`
- Redirect to: `redirectUrl`
- Schedule summary: human-readable compact text, e.g. `Mon–Fri 09:00–17:00 · 30 min` or `Always redirect` when no schedule
- Enabled / disabled state

**Per-rule actions**

- Enable / Disable
- Edit → modal
- Delete → confirm, then remove
- Move up / down (reorder; persists order)
- Duplicate → clone with new id and name suffix (e.g. `" (copy)"`)

**Empty state:** message + CTA to create the first rule.

## Create / Edit modal

Single modal for create and edit.

**Fields**

1. **Name** (required)
2. **URL patterns** — multi-row add/remove; each pattern required non-empty; helper text for `*` wildcards
3. **Redirect URL** (required, must parse as URL)
4. **Weekly schedule** — seven day rows (Sun–Sat). Per day:
   - optional `limitMinutes` (≥ 0)
   - zero or more time windows (`start` / `end`)
5. **Enabled** — checkbox; default `true` for new rules

**Validation**

- Name, ≥1 pattern, valid redirect URL required
- Each window: valid `HH:mm`, `start` < `end`
- Limit, if set, is a finite number ≥ 0

**Actions:** Save / Cancel. Save writes through storage helpers and closes the modal; Cancel discards.

Modal includes a short enforcement summary so users understand empty schedule ⇒ always redirect.

## Architecture

| Module | Responsibility |
|--------|----------------|
| `src/types.ts` | `LimitRule`, `DaySchedule`, `TimeWindow`, settings types |
| `src/shared/storage.ts` | get/save settings & rules; run migration on read |
| `src/shared/schedule.ts` | Pure helpers: hasSchedule, isDayConfigured, isWithinWindows, limitForDay, summarizeSchedule, shouldRedirect (given usage) |
| `src/shared/matching.ts` | Pattern match helper (for future engine; optional use in UI validation) |
| `src/options/rules-list.ts` | Toolbar, list render, per-rule actions |
| `src/options/rule-form.ts` | Modal create/edit |
| `src/options/main.ts` | Boot, event wiring, re-render on `chrome.storage.onChanged` |
| `src/options/index.html` / `styles.css` | Structure and styles |

Background service worker keeps placeholder navigation hooks for now; only types/storage must stay compatible.

**Data flow:** UI mutations → `saveRules` → `chrome.storage.local` → options (and popup) refresh.

**Errors:** inline form errors keep the modal open; delete uses confirm; storage failures show a short page-level message.

## Testing

- Unit tests for `schedule.ts` helpers covering: always-redirect (empty schedule), unconfigured weekday when other days exist, whole-day with limit, in/out of windows, limit exhausted.
- Unit tests for legacy rule migration.
- Manual check: create, edit, disable, reorder, duplicate, delete in the loaded extension options tab.

## Out of scope (this pass)

- Import / Export / Organize / Help implementations
- Storage sync checkbox / `chrome.storage.sync`
- Full background time-tracking and redirect engine (contract only)
- Cross-midnight time windows
- React or other UI frameworks

## Success criteria

- Options page is a usable Manage Rules screen matching the agreed layout and actions.
- Users can fully define rules (patterns, redirect, per-day limits and windows) via the modal.
- Rules persist and reorder correctly.
- Schedule helpers encode the enforcement contract for the next engine pass.
