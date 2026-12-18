import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DEMO_STATES } from "../js/constants.js";
import { loadStudioData } from "../js/data.js";
import { deriveWorkItems } from "../js/derive.js";
import { createFilters, selectWorkView } from "../js/filters.js";
import { DISPLAY_GROUPS, groupForDisplay } from "../js/groups.js";
import { renderDetailDrawer, renderWorkContent } from "../js/render.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

async function readLocalJson(relativePath) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const raw = await readFile(fullPath, "utf8");
  return JSON.parse(raw);
}

test("Stage 3 grouping: partitions into 6 groups without duplication across all demo states", async () => {
  const normal = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derivedNormal = deriveWorkItems(normal.items, normal.today, normal.directory);
  const groups = groupForDisplay(derivedNormal);

  assert.deepEqual(
    groups.map((g) => [g.key, g.count]),
    [
      [DISPLAY_GROUPS.ATTENTION, 13],
      [DISPLAY_GROUPS.WAITING_ON_CLIENT, 5],
      [DISPLAY_GROUPS.DUE_TODAY, 4],
      [DISPLAY_GROUPS.UPCOMING, 12],
      [DISPLAY_GROUPS.LATER, 7],
      [DISPLAY_GROUPS.DONE, 9],
    ]
  );

  for (const state of [DEMO_STATES.NORMAL, DEMO_STATES.EMPTY, DEMO_STATES.OVERLOAD]) {
    const data = await loadStudioData({ state, fetchJson: readLocalJson });
    const derived = deriveWorkItems(data.items, data.today, data.directory);
    const grouped = groupForDisplay(derived);
    const ids = grouped.flatMap((g) => g.items.map((i) => i.id));
    assert.equal(ids.length, derived.length);
    assert.equal(new Set(ids).size, derived.length);
  }
});

test("Stage 3 cards & collapsible groups: renders full owner names, simultaneous flags, and collapsed panels", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const view = selectWorkView(derived, createFilters(), data.directory);

  const panels = {
    stateBannerEl: { hidden: true, textContent: "" },
    groupControlsEl: { hidden: true },
    loadingEl: { hidden: false },
    errorEl: { hidden: true },
    emptyEl: { hidden: true, innerHTML: "" },
    groupsEl: { innerHTML: "" },
  };

  const renderedGroups = renderWorkContent({
    ...panels,
    view,
    demoState: DEMO_STATES.NORMAL,
    activeFiltersPresent: false,
    collapsedGroups: new Set([DISPLAY_GROUPS.DONE]),
    selectedItemId: "WRD-128",
  });

  assert.equal(renderedGroups.length, 6);
  assert.equal(panels.groupControlsEl.hidden, false);

  // Full owner names (not initials alone) and simultaneous non-color condition labels
  assert.ok(panels.groupsEl.innerHTML.includes("Mihir Kapoor · Arjun Kale"));
  assert.ok(panels.groupsEl.innerHTML.includes("▲</span> Overdue"));
  assert.ok(panels.groupsEl.innerHTML.includes("■</span> Blocked"));
  assert.ok(panels.groupsEl.innerHTML.includes("◎</span> Waiting on client"));
  assert.ok(panels.groupsEl.innerHTML.includes("⚡</span> Urgent"));

  // Completed group starts collapsed with aria-expanded="false" and hidden panel
  assert.ok(panels.groupsEl.innerHTML.includes('data-group-toggle="done"'));
  assert.ok(panels.groupsEl.innerHTML.includes('aria-expanded="false"'));
  assert.ok(panels.groupsEl.innerHTML.includes('id="group-panel-done" class="triage-group-panel" hidden'));
});

test("Stage 3 detail drawer: displays complete JSON & directory info without inventing fields", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const wrd128 = derived.find((item) => item.id === "WRD-128");

  const drawerIdEl = { textContent: "" };
  const drawerStageEl = { textContent: "" };
  const drawerBodyEl = { innerHTML: "" };

  renderDetailDrawer({
    drawerIdEl,
    drawerStageEl,
    drawerBodyEl,
    item: wrd128,
    today: data.today,
    directory: data.directory,
  });

  assert.equal(drawerIdEl.textContent, "WRD-128");
  assert.equal(drawerStageEl.textContent, "Pre-production & Shoots");
  assert.ok(drawerBodyEl.innerHTML.includes("Location + props list for Bloom Men shoot"));
  assert.ok(drawerBodyEl.innerHTML.includes("Bloom Skincare"));
  assert.ok(drawerBodyEl.innerHTML.includes("Bloom Glow, Bloom Men"));
  assert.ok(drawerBodyEl.innerHTML.includes("Mihir Kapoor"));
  assert.ok(drawerBodyEl.innerHTML.includes("Copywriter"));
  assert.ok(drawerBodyEl.innerHTML.includes("Arjun Kale"));
  assert.ok(drawerBodyEl.innerHTML.includes("Account manager"));
  assert.ok(drawerBodyEl.innerHTML.includes("2026-11-16"));
  assert.ok(drawerBodyEl.innerHTML.includes("2026-11-20"));
});
