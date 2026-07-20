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
