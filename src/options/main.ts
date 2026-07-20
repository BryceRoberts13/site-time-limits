import { getRules } from "../shared/storage";

async function render(): Promise<void> {
  const rules = await getRules();
  const empty = document.getElementById("empty-state");
  const list = document.getElementById("rules-list");
  if (!empty || !list) return;

  if (rules.length === 0) {
    empty.hidden = false;
    list.replaceChildren();
    return;
  }

  empty.hidden = true;
  list.replaceChildren(
    ...rules.map((rule) => {
      const item = document.createElement("li");
      item.textContent = `${rule.name} — ${rule.limitMinutes} min`;
      return item;
    }),
  );
}

void render();
