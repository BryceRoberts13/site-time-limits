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
