import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DEMO_STATES, QUICK_FILTERS, SORT_OPTIONS, STATUSES } from "../js/constants.js";
import { loadStudioData } from "../js/data.js";
import { computeSummary, deriveWorkItems } from "../js/derive.js";
import { escapeHtml, hasActiveFilters } from "../js/dom.js";
import { createFilters, filterWorkItems, selectWorkView, sortWorkItems } from "../js/filters.js";
import { renderWorkContent } from "../js/render.js";
import { initTheme, resolveInitialTheme, THEMES } from "../js/theme.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

async function readLocalJson(relativePath) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const raw = await readFile(fullPath, "utf8");
  return JSON.parse(raw);
}

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
}

function createStubRoot() {
  const attrs = new Map();
  return {
    style: {},
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k),
  };
}

function createMockMatchMedia(initialDark = false) {
  let matches = initialDark;
  const listeners = new Set();
  const matchMediaFn = () => ({
    get matches() {
      return matches;
    },
    addEventListener: (_type, cb) => listeners.add(cb),
  });
  return {
    matchMediaFn,
    triggerChange(nextDark) {
      matches = nextDark;
      for (const cb of listeners) {
        cb({ matches: nextDark });
      }
    },
  };
}

test("theme: respects system preference when unsaved, persists explicit toggles", () => {
  const storage = createMemoryStorage();
  const root = createStubRoot();
  const media = createMockMatchMedia(true);

  assert.equal(resolveInitialTheme({ storage, matchMediaFn: media.matchMediaFn }), THEMES.DARK);

  const changes = [];
  const controller = initTheme({
    storage,
    matchMediaFn: media.matchMediaFn,
    rootElement: root,
    onChange: (theme) => changes.push(theme),
  });

  assert.equal(controller.getTheme(), THEMES.DARK);
  assert.equal(root.getAttribute("data-theme"), "dark");

  // System change propagates while no explicit preference is saved.
  media.triggerChange(false);
  assert.equal(controller.getTheme(), THEMES.LIGHT);
  assert.equal(root.getAttribute("data-theme"), "light");

  // Explicit toggle persists to localStorage and stops auto-switching on OS change.
  controller.toggleTheme();
  assert.equal(controller.getTheme(), THEMES.DARK);
  assert.equal(storage.getItem("studio-work-tracker-theme"), "dark");

  media.triggerChange(false);
  assert.equal(controller.getTheme(), THEMES.DARK);
  assert.deepEqual(changes, ["light", "dark"]);
});

test("dom & title sort: escapes HTML, detects active filters, sorts by title", async () => {
  assert.equal(escapeHtml(`<script>"a"&'b'</script>`), "&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;");
  assert.equal(hasActiveFilters(createFilters()), false);
  assert.equal(hasActiveFilters(createFilters({ search: "chai" })), true);
  assert.equal(hasActiveFilters(createFilters({ hideDone: true })), true);
  assert.equal(hasActiveFilters(createFilters({ quickFilter: QUICK_FILTERS.BLOCKED })), true);

  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const titleSorted = sortWorkItems(derived, SORT_OPTIONS.TITLE);

  for (let i = 1; i < titleSorted.length; i += 1) {
    assert.ok(titleSorted[i - 1].title.localeCompare(titleSorted[i].title) <= 0);
  }
});

test("render integration: renders normal, empty, filtered-empty, and overload states accurately", async () => {
  function makePanelRefs() {
    return {
      stateBannerEl: { hidden: true, textContent: "" },
      loadingEl: { hidden: false },
      errorEl: { hidden: true },
      emptyEl: { hidden: true, innerHTML: "" },
      groupsEl: { innerHTML: "" },
    };
  }

  // Normal state with overdue quick filter
  const normalData = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const normalDerived = deriveWorkItems(normalData.items, normalData.today, normalData.directory);
  const overdueView = selectWorkView(
    normalDerived,
    createFilters({ quickFilter: QUICK_FILTERS.OVERDUE }),
    normalData.directory
  );
  const normalPanels = makePanelRefs();
  renderWorkContent({
    ...normalPanels,
    view: overdueView,
    demoState: DEMO_STATES.NORMAL,
    activeFiltersPresent: true,
  });

  assert.equal(normalPanels.stateBannerEl.hidden, true);
  assert.equal(normalPanels.emptyEl.hidden, true);
  assert.ok(normalPanels.groupsEl.innerHTML.includes("WRD-128"));
  assert.ok(normalPanels.groupsEl.innerHTML.includes("Overdue"));
  assert.ok(normalPanels.groupsEl.innerHTML.includes("Blocked"));

  // Tile counts scoped to client stay consistent with Stage 1 summary
  const sunriseItems = filterWorkItems(normalDerived, { client: "Sunrise Foods" });
  const sunriseSummary = computeSummary(sunriseItems, normalData.directory);
  assert.equal(sunriseSummary.overdue, 4);
  assert.equal(sunriseSummary.waitingOnClient, 3);

  // Regression: status=blocked alone renders all 4 blocked records matching the Blocked tile
  const blockedOnlyView = selectWorkView(
    normalDerived,
    createFilters({ status: STATUSES.BLOCKED }),
    normalData.directory
  );
  assert.equal(blockedOnlyView.items.length, 4);
  assert.equal(blockedOnlyView.totalSummary.blocked, 4);
  const blockedPanels = makePanelRefs();
  renderWorkContent({
    ...blockedPanels,
    view: blockedOnlyView,
    demoState: DEMO_STATES.NORMAL,
    activeFiltersPresent: true,
  });
  for (const id of ["WRD-113", "WRD-120", "WRD-121", "WRD-128"]) {
    assert.ok(blockedPanels.groupsEl.innerHTML.includes(id), `Missing ${id} in blocked view`);
  }

  // Filtered-empty state
  const emptyFilteredView = selectWorkView(
    normalDerived,
    createFilters({ search: "NONEXISTENT_DELIVERABLE_XYZ" }),
    normalData.directory
  );
  const filteredEmptyPanels = makePanelRefs();
  renderWorkContent({
    ...filteredEmptyPanels,
    view: emptyFilteredView,
    demoState: DEMO_STATES.NORMAL,
    activeFiltersPresent: true,
  });
  assert.equal(filteredEmptyPanels.emptyEl.hidden, false);
  assert.ok(filteredEmptyPanels.emptyEl.innerHTML.includes("No jobs match the current filters"));

  // Empty demo state (0 jobs)
  const emptyData = await loadStudioData({ state: DEMO_STATES.EMPTY, fetchJson: readLocalJson });
  const emptyDerived = deriveWorkItems(emptyData.items, emptyData.today, emptyData.directory);
  const emptyView = selectWorkView(emptyDerived, createFilters(), emptyData.directory);
  const emptyPanels = makePanelRefs();
  renderWorkContent({
    ...emptyPanels,
    view: emptyView,
    demoState: DEMO_STATES.EMPTY,
    activeFiltersPresent: false,
  });
  assert.equal(emptyPanels.emptyEl.hidden, false);
  assert.ok(emptyPanels.emptyEl.innerHTML.includes("No work items in this workspace"));

  // Overload demo state (250 jobs)
  const overloadData = await loadStudioData({ state: DEMO_STATES.OVERLOAD, fetchJson: readLocalJson });
  const overloadDerived = deriveWorkItems(overloadData.items, overloadData.today, overloadData.directory);
  const overloadView = selectWorkView(overloadDerived, createFilters(), overloadData.directory);
  const overloadPanels = makePanelRefs();
  renderWorkContent({
    ...overloadPanels,
    view: overloadView,
    demoState: DEMO_STATES.OVERLOAD,
    activeFiltersPresent: false,
  });
  assert.equal(overloadPanels.stateBannerEl.hidden, false);
  assert.ok(overloadPanels.stateBannerEl.textContent.includes("250 jobs loaded"));
  assert.ok(overloadPanels.groupsEl.innerHTML.includes("WRD-350"));
});
