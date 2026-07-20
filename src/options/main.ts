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
