import { getRules } from "../shared/storage";

const status = document.getElementById("status");
const openOptions = document.getElementById("open-options");

async function render(): Promise<void> {
  const rules = await getRules();
  const enabled = rules.filter((rule) => rule.enabled).length;
  if (status) {
    status.textContent =
      enabled === 0
        ? "No active rules"
        : `${enabled} active rule${enabled === 1 ? "" : "s"}`;
  }
}

openOptions?.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
});

void render();
