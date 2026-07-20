import { getSettings } from "../shared/storage";

chrome.runtime.onInstalled.addListener(() => {
  console.log("Site Time Limits installed");
});

/**
 * MVP hooks (to be implemented):
 * - Track active tab time against matching rules for today's day-of-week
 * - On navigation to a matched URL past the limit, redirect to rule.redirectUrl
 */
chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  if (details.frameId !== 0) return;

  const settings = await getSettings();
  if (settings.rules.length === 0) return;

  // Placeholder: matching, usage checks, and redirects land here.
  void details.url;
});

chrome.alarms.create("tick", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "tick") return;
  // Placeholder: accumulate active time for the focused tab.
});
