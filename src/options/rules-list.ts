import type { LimitRule } from "../types";
import { getRules, saveRules } from "../shared/storage";
import { summarizeSchedule } from "../shared/schedule";
import { openCreateRuleDialog, openEditRuleDialog } from "./rule-form";

export interface BindRulesListOptions {
  onError: (message: string) => void;
  refresh: () => Promise<void>;
}

function requireElement<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`rules-list: missing required element #${id}`);
  }
  return el as unknown as T;
}

function buildActionButton(
  label: string,
  action: string,
  extraClass?: string,
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = label;
  btn.dataset.action = action;
  if (extraClass) btn.className = extraClass;
  return btn;
}

function buildRuleCard(rule: LimitRule): HTMLLIElement {
  const item = document.createElement("li");
  item.className = rule.enabled ? "rule-card" : "rule-card disabled";
  item.dataset.id = rule.id;

  const heading = document.createElement("h3");
  heading.textContent = rule.enabled ? rule.name : `${rule.name} (disabled)`;
  item.appendChild(heading);

  const details = document.createElement("dl");
  details.className = "rule-meta";

  const addDetail = (label: string, value: string) => {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    details.append(dt, dd);
  };

  addDetail("Sites", rule.urlPatterns.join(", "));
  addDetail("Redirect to", rule.redirectUrl);
  addDetail("Schedule", summarizeSchedule(rule));
  item.appendChild(details);

  const actions = document.createElement("div");
  actions.className = "rule-actions";
  actions.append(
    buildActionButton(rule.enabled ? "Disable" : "Enable", "toggle"),
    buildActionButton("Edit", "edit", "btn-edit"),
    buildActionButton("Delete", "delete", "btn-delete"),
    buildActionButton("▲", "up"),
    buildActionButton("▼", "down"),
    buildActionButton("Duplicate", "duplicate"),
  );
  item.appendChild(actions);

  return item;
}

export function renderRulesList(rules: LimitRule[]): void {
  const empty = requireElement<HTMLElement>("empty-state");
  const list = requireElement<HTMLElement>("rules-list");

  if (rules.length === 0) {
    empty.hidden = false;
    list.replaceChildren();
    return;
  }

  empty.hidden = true;
  list.replaceChildren(...rules.map(buildRuleCard));
}

export function bindRulesList(options: BindRulesListOptions): void {
  const { onError, refresh } = options;

  async function withErrorHandling(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  }

  async function createRule(): Promise<void> {
    const result = await openCreateRuleDialog();
    if (!result) return;
    await withErrorHandling(async () => {
      const rules = await getRules();
      await saveRules([...rules, result]);
      await refresh();
    });
  }

  const btnCreate = document.getElementById("btn-create");
  btnCreate?.addEventListener("click", () => void createRule());

  const btnEmptyCreate = document.getElementById("btn-empty-create");
  btnEmptyCreate?.addEventListener("click", () => void createRule());

  const stubButtons =
    document.querySelectorAll<HTMLElement>("[data-stub]");
  stubButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      alert(`${btn.dataset.stub} — coming soon`);
    });
  });

  const list = requireElement<HTMLElement>("rules-list");
  list.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>("button[data-action]");
    if (!button) return;
    const card = button.closest<HTMLElement>(".rule-card");
    const id = card?.dataset.id;
    if (!id) return;

    const action = button.dataset.action;

    switch (action) {
      case "toggle":
        void withErrorHandling(async () => {
          const rules = await getRules();
          const next = rules.map((r) =>
            r.id === id ? { ...r, enabled: !r.enabled } : r,
          );
          await saveRules(next);
          await refresh();
        });
        break;

      case "edit":
        void withErrorHandling(async () => {
          const rules = await getRules();
          const rule = rules.find((r) => r.id === id);
          if (!rule) return;
          const result = await openEditRuleDialog(rule);
          if (!result) return;
          const next = rules.map((r) => (r.id === id ? result : r));
          await saveRules(next);
          await refresh();
        });
        break;

      case "delete":
        if (!confirm("Delete this rule?")) return;
        void withErrorHandling(async () => {
          const rules = await getRules();
          const next = rules.filter((r) => r.id !== id);
          await saveRules(next);
          await refresh();
        });
        break;

      case "up":
        void withErrorHandling(async () => {
          const rules = await getRules();
          const index = rules.findIndex((r) => r.id === id);
          if (index <= 0) return;
          const next = [...rules];
          [next[index - 1], next[index]] = [next[index], next[index - 1]];
          await saveRules(next);
          await refresh();
        });
        break;

      case "down":
        void withErrorHandling(async () => {
          const rules = await getRules();
          const index = rules.findIndex((r) => r.id === id);
          if (index === -1 || index >= rules.length - 1) return;
          const next = [...rules];
          [next[index], next[index + 1]] = [next[index + 1], next[index]];
          await saveRules(next);
          await refresh();
        });
        break;

      case "duplicate":
        void withErrorHandling(async () => {
          const rules = await getRules();
          const index = rules.findIndex((r) => r.id === id);
          if (index === -1) return;
          const original = rules[index];
          const clone: LimitRule = {
            ...original,
            id: crypto.randomUUID(),
            name: `${original.name} (copy)`,
          };
          const next = [...rules];
          next.splice(index + 1, 0, clone);
          await saveRules(next);
          await refresh();
        });
        break;

      default:
        break;
    }
  });
}
