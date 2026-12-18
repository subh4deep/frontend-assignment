import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DEMO_STATES, STAGES } from "../js/constants.js";
import { loadStudioData } from "../js/data.js";
import { computeSummary, deriveWorkItems } from "../js/derive.js";
import { createFilters, selectWorkView } from "../js/filters.js";
import { DISPLAY_GROUPS } from "../js/groups.js";
import { renderHeader, renderSidebar, renderWorkContent } from "../js/render.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

async function readLocalJson(relativePath) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const raw = await readFile(fullPath, "utf8");
  return JSON.parse(raw);
}

test("P3 header eyebrow: displays combined client and stage when both filters are active", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const totalSummary = computeSummary(derived, data.directory);

  const pageEyebrowEl = { textContent: "" };
  const pageTitleEl = { textContent: "" };
  const subtitleEl = { textContent: "" };
  const refDatePillEl = { hidden: true };
  const refDateValueEl = { textContent: "", setAttribute: () => {} };

  renderHeader({
    pageEyebrowEl,
    pageTitleEl,
    subtitleEl,
    refDatePillEl,
    refDateValueEl,
    demoButtons: [],
    themeButtons: [],
    today: data.today,
    totalSummary,
    filters: createFilters({ client: "Sunrise Foods", stage: STAGES.POST }),
    demoState: DEMO_STATES.NORMAL,
    theme: "light",
  });

  assert.equal(pageEyebrowEl.textContent, "Sunrise Foods · Post-production");
  assert.equal(pageTitleEl.textContent, "Sunrise Foods");
});

test("P3 ARIA semantics: omits aria-current on inactive stage links and keeps concise h2 group headings", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const view = selectWorkView(derived, createFilters({ stage: STAGES.POST }), data.directory);

  const stageLinksEl = { innerHTML: "" };
  const clientLinksEl = { innerHTML: "" };
  renderSidebar({
    stageLinksEl,
    clientLinksEl,
    totalSummary: view.totalSummary,
    stageCounts: { [STAGES.SHOOTS]: 13, [STAGES.POST]: 31, [STAGES.DELIVERIES]: 6 },
    filters: view.filters,
  });

  assert.ok(stageLinksEl.innerHTML.includes('aria-current="page"'));
  assert.equal(stageLinksEl.innerHTML.includes('aria-current="false"'), false);

  const panels = {
    stateBannerEl: { hidden: true, textContent: "" },
    groupControlsEl: { hidden: true },
    loadingEl: { hidden: false },
    errorEl: { hidden: true },
    emptyEl: { hidden: true, innerHTML: "" },
    groupsEl: { innerHTML: "" },
  };

  renderWorkContent({
    ...panels,
    view,
    demoState: DEMO_STATES.NORMAL,
    activeFiltersPresent: true,
    collapsedGroups: new Set([DISPLAY_GROUPS.DONE]),
  });

  assert.ok(panels.groupsEl.innerHTML.includes('<h2 class="triage-group-title" id="group-heading-attention">Needs attention</h2>'));
  assert.ok(panels.groupsEl.innerHTML.includes('aria-label="Collapse Needs attention ('));
  assert.ok(panels.groupsEl.innerHTML.includes('aria-label="Expand Completed ('));
});
