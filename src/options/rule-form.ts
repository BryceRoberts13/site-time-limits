import type { DayOfWeek, DaySchedule, LimitRule, TimeWindow } from "../types";
import { parseHhMm } from "../shared/schedule";

const DAYS: DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];
const DAY_LABELS: Record<DayOfWeek, string> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

interface Elements {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  title: HTMLElement;
  formError: HTMLElement;
  fieldName: HTMLInputElement;
  patternsList: HTMLElement;
  btnAddPattern: HTMLButtonElement;
  fieldRedirect: HTMLInputElement;
  scheduleList: HTMLElement;
  fieldEnabled: HTMLInputElement;
  btnCancel: HTMLButtonElement;
}

let cachedElements: Elements | null = null;
let activeResolve: ((value: LimitRule | null) => void) | null = null;

function requireElement<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`rule-form: missing required element #${id}`);
  }
  return el as unknown as T;
}

function getElements(): Elements {
  if (cachedElements) return cachedElements;

  const els: Elements = {
    dialog: requireElement<HTMLDialogElement>("rule-dialog"),
    form: requireElement<HTMLFormElement>("rule-form"),
    title: requireElement<HTMLElement>("dialog-title"),
    formError: requireElement<HTMLElement>("form-error"),
    fieldName: requireElement<HTMLInputElement>("field-name"),
    patternsList: requireElement<HTMLElement>("patterns-list"),
    btnAddPattern: requireElement<HTMLButtonElement>("btn-add-pattern"),
    fieldRedirect: requireElement<HTMLInputElement>("field-redirect"),
    scheduleList: requireElement<HTMLElement>("schedule-list"),
    fieldEnabled: requireElement<HTMLInputElement>("field-enabled"),
    btnCancel: requireElement<HTMLButtonElement>("btn-cancel"),
  };

  cachedElements = els;
  initListeners(els);
  return els;
}

function initListeners(els: Elements): void {
  els.btnAddPattern.addEventListener("click", () => {
    const current = getPatternValues(els.patternsList);
    current.push("");
    renderPatternRows(els.patternsList, current);
  });

  els.btnCancel.addEventListener("click", () => {
    closeDialog(els, null);
  });

  // Clicking the backdrop lands the click target on the dialog itself
  // (not on any element inside the form), so this detects outside clicks.
  els.dialog.addEventListener("click", (event) => {
    if (event.target === els.dialog) {
      closeDialog(els, null);
    }
  });

  // Fires for both Escape ("cancel" -> native close) and any other close path.
  // If we already resolved explicitly, activeResolve is cleared and this is a no-op.
  els.dialog.addEventListener("close", () => {
    resolveActive(null);
  });

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const { rule, error } = readForm(els);
    if (error || !rule) {
      els.formError.textContent = error ?? "Please fix the errors above.";
      els.formError.hidden = false;
      return;
    }
    els.formError.hidden = true;
    closeDialog(els, rule);
  });
}

function resolveActive(value: LimitRule | null): void {
  const resolve = activeResolve;
  activeResolve = null;
  resolve?.(value);
}

function closeDialog(els: Elements, value: LimitRule | null): void {
  // Capture and clear before close() so the "close" event listener's
  // fallback resolveActive(null) becomes a no-op (activeResolve already null).
  const resolve = activeResolve;
  activeResolve = null;
  els.dialog.close();
  resolve?.(value);
}

function getPatternValues(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLInputElement>(".pattern-input"),
  ).map((input) => input.value);
}

function renderPatternRows(container: HTMLElement, patterns: string[]): void {
  const values = patterns.length > 0 ? patterns : [""];
  container.replaceChildren(
    ...values.map((value, index) => {
      const row = document.createElement("div");
      row.className = "pattern-row";

      const input = document.createElement("input");
      input.type = "text";
      input.className = "pattern-input";
      input.value = value;
      input.placeholder = "https://example.com/*";
      input.setAttribute("aria-label", `URL pattern ${index + 1}`);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        const current = getPatternValues(container);
        current.splice(index, 1);
        renderPatternRows(container, current);
      });

      row.append(input, removeBtn);
      return row;
    }),
  );
}

function getWindowValues(container: HTMLElement): TimeWindow[] {
  const starts = Array.from(
    container.querySelectorAll<HTMLInputElement>(".window-start-input"),
  );
  const ends = Array.from(
    container.querySelectorAll<HTMLInputElement>(".window-end-input"),
  );
  return starts.map((start, index) => ({
    start: start.value,
    end: ends[index]?.value ?? "",
  }));
}

function renderWindowRows(container: HTMLElement, windows: TimeWindow[]): void {
  container.replaceChildren(
    ...windows.map((timeWindow, index) => {
      const row = document.createElement("div");
      row.className = "window-row";

      const startInput = document.createElement("input");
      startInput.type = "time";
      startInput.className = "window-start-input";
      startInput.value = timeWindow.start;
      startInput.setAttribute("aria-label", "Window start time");

      const endInput = document.createElement("input");
      endInput.type = "time";
      endInput.className = "window-end-input";
      endInput.value = timeWindow.end;
      endInput.setAttribute("aria-label", "Window end time");

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        const current = getWindowValues(container);
        current.splice(index, 1);
        renderWindowRows(container, current);
      });

      row.append(startInput, endInput, removeBtn);
      return row;
    }),
  );
}

function renderDayBlock(day: DayOfWeek, daySchedule: DaySchedule | undefined): HTMLElement {
  const block = document.createElement("div");
  block.className = "day-row";
  block.dataset.day = String(day);

  const heading = document.createElement("h4");
  heading.textContent = DAY_LABELS[day];
  block.appendChild(heading);

  const limitLabel = document.createElement("label");
  limitLabel.className = "field";
  const limitSpan = document.createElement("span");
  limitSpan.textContent = "Limit (minutes)";
  const limitInput = document.createElement("input");
  limitInput.type = "number";
  limitInput.min = "0";
  limitInput.className = "day-limit-input";
  limitInput.value =
    daySchedule?.limitMinutes != null ? String(daySchedule.limitMinutes) : "";
  limitLabel.append(limitSpan, limitInput);
  block.appendChild(limitLabel);

  const windowsContainer = document.createElement("div");
  windowsContainer.className = "windows-list";
  block.appendChild(windowsContainer);
  renderWindowRows(windowsContainer, daySchedule?.windows ?? []);

  const addWindowBtn = document.createElement("button");
  addWindowBtn.type = "button";
  addWindowBtn.textContent = "Add window";
  addWindowBtn.addEventListener("click", () => {
    const current = getWindowValues(windowsContainer);
    current.push({ start: "", end: "" });
    renderWindowRows(windowsContainer, current);
  });
  block.appendChild(addWindowBtn);

  return block;
}

function renderScheduleEditor(
  container: HTMLElement,
  schedule: Partial<Record<DayOfWeek, DaySchedule>>,
): void {
  container.replaceChildren(
    ...DAYS.map((day) => renderDayBlock(day, schedule[day])),
  );
}

function readForm(els: Elements): { rule?: LimitRule; error?: string } {
  const name = els.fieldName.value.trim();
  if (!name) {
    return { error: "Name is required." };
  }

  const patterns = getPatternValues(els.patternsList)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (patterns.length === 0) {
    return { error: "At least one URL pattern is required." };
  }

  const redirectUrl = els.fieldRedirect.value.trim();
  try {
    new URL(redirectUrl);
  } catch {
    return { error: "Redirect URL must be a valid absolute URL." };
  }

  const schedule: Partial<Record<DayOfWeek, DaySchedule>> = {};
  const dayBlocks = Array.from(
    els.scheduleList.querySelectorAll<HTMLElement>(".day-row"),
  );
  for (const block of dayBlocks) {
    const day = Number(block.dataset.day) as DayOfWeek;
    const limitInput = block.querySelector<HTMLInputElement>(".day-limit-input");
    const windowsContainer = block.querySelector<HTMLElement>(".windows-list");
    const limitStr = limitInput?.value.trim() ?? "";
    const windowValues = windowsContainer ? getWindowValues(windowsContainer) : [];

    if (limitStr === "" && windowValues.length === 0) {
      continue;
    }

    let limitMinutes: number | null = null;
    if (limitStr !== "") {
      const n = Number(limitStr);
      if (!Number.isFinite(n) || n < 0) {
        return { error: `${DAY_LABELS[day]}: limit must be a number ≥ 0.` };
      }
      limitMinutes = n;
    }

    const windows: TimeWindow[] = [];
    for (const w of windowValues) {
      const start = parseHhMm(w.start);
      const end = parseHhMm(w.end);
      if (start == null || end == null) {
        return { error: `${DAY_LABELS[day]}: window times must be valid HH:mm.` };
      }
      if (start >= end) {
        return { error: `${DAY_LABELS[day]}: window start must be before end.` };
      }
      windows.push({ start: w.start, end: w.end });
    }

    schedule[day] = { windows, limitMinutes };
  }

  const id = els.form.dataset.ruleId || crypto.randomUUID();

  return {
    rule: {
      id,
      name,
      enabled: els.fieldEnabled.checked,
      urlPatterns: patterns,
      redirectUrl,
      schedule,
    },
  };
}

function defaultRule(): LimitRule {
  return {
    id: crypto.randomUUID(),
    name: "",
    enabled: true,
    urlPatterns: [""],
    redirectUrl: "",
    schedule: {},
  };
}

function openDialog(initial: LimitRule | null): Promise<LimitRule | null> {
  const els = getElements();
  const rule = initial ?? defaultRule();

  els.title.textContent = initial ? "Edit rule" : "Create rule";
  els.form.dataset.ruleId = rule.id;
  els.fieldName.value = rule.name;
  els.fieldRedirect.value = rule.redirectUrl;
  els.fieldEnabled.checked = rule.enabled;
  els.formError.hidden = true;
  els.formError.textContent = "";
  renderPatternRows(els.patternsList, rule.urlPatterns);
  renderScheduleEditor(els.scheduleList, rule.schedule);

  return new Promise<LimitRule | null>((resolve) => {
    activeResolve = resolve;
    els.dialog.showModal();
  });
}

export function openCreateRuleDialog(): Promise<LimitRule | null> {
  return openDialog(null);
}

export function openEditRuleDialog(rule: LimitRule): Promise<LimitRule | null> {
  return openDialog(rule);
}
