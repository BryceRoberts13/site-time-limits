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
