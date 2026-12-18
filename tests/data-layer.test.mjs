import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEMO_STATES,
  INDICATORS,
  QUICK_FILTERS,
  SORT_OPTIONS,
  STATUS_LIST,
  STATUSES,
  TRIAGE_GROUPS,
} from "../js/constants.js";
import { addDays, diffDays, formatShortDate, getDueMeta, parseIsoDate } from "../js/dates.js";
import { createDirectory } from "../js/directory.js";
import { loadStudioData, parseDemoState } from "../js/data.js";
import { computeSummary, deriveWorkItems, groupWorkItems } from "../js/derive.js";
import {
  createFilters,
  filterWorkItems,
  selectWorkView,
  sortWorkItems,
} from "../js/filters.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

async function readLocalJson(relativePath) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const raw = await readFile(fullPath, "utf8");
  return JSON.parse(raw);
}

test("dates: pure calendar math relative to JSON reference date", () => {
  assert.deepEqual(parseIsoDate("2026-11-20"), {
    year: 2026,
    month: 11,
    day: 20,
    utcMs: Date.UTC(2026, 10, 20),
  });

  assert.throws(() => parseIsoDate("2026-02-30"), RangeError);
  assert.throws(() => parseIsoDate("20-11-2026"), RangeError);

  assert.equal(diffDays("2026-11-16", "2026-11-20"), -4);
  assert.equal(diffDays("2026-11-20", "2026-11-20"), 0);
  assert.equal(diffDays("2026-11-25", "2026-11-20"), 5);

  assert.equal(addDays("2026-11-29", 3), "2026-12-02");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(formatShortDate("2026-11-20"), "Nov 20");

  const overdueMeta = getDueMeta("2026-11-17", "2026-11-20");
  assert.equal(overdueMeta.isOverdue, true);
  assert.equal(overdueMeta.isDueToday, false);
  assert.equal(overdueMeta.relativeLabel, "3d overdue");

  const todayMeta = getDueMeta("2026-11-20", "2026-11-20");
  assert.equal(todayMeta.isOverdue, false);
  assert.equal(todayMeta.isDueToday, true);
  assert.equal(todayMeta.relativeLabel, "Due today");

  const donePastMeta = getDueMeta("2026-11-17", "2026-11-20", { isDone: true });
  assert.equal(donePastMeta.isOverdue, false);
  assert.equal(donePastMeta.isDueToday, false);
  assert.equal(donePastMeta.relativeLabel, "Done · Nov 17");
});

test("data & URL state: normal (50), empty (0), and overload (250) demo states", async () => {
  assert.equal(parseDemoState("?state=normal"), DEMO_STATES.NORMAL);
  assert.equal(parseDemoState("?state=empty"), DEMO_STATES.EMPTY);
  assert.equal(parseDemoState("?state=overload"), DEMO_STATES.OVERLOAD);
  assert.equal(parseDemoState("?foo=bar&state=OVERLOAD"), DEMO_STATES.OVERLOAD);
  assert.equal(parseDemoState("?state=invalid"), DEMO_STATES.NORMAL);
  assert.equal(parseDemoState(""), DEMO_STATES.NORMAL);

  const normal = await loadStudioData({ state: "?state=normal", fetchJson: readLocalJson });
  assert.equal(normal.state, DEMO_STATES.NORMAL);
  assert.equal(normal.today, "2026-11-20");
  assert.equal(normal.items.length, 50);
  assert.equal(normal.directory.people.length, 7);
  assert.equal(normal.directory.clients.length, 5);

  const empty = await loadStudioData({ state: "?state=empty", fetchJson: readLocalJson });
  assert.equal(empty.state, DEMO_STATES.EMPTY);
  assert.equal(empty.today, "2026-11-20");
  assert.equal(empty.items.length, 0);
  assert.equal(empty.directory.clients.length, 5);

  const overload = await loadStudioData({ state: "?state=overload", fetchJson: readLocalJson });
  assert.equal(overload.state, DEMO_STATES.OVERLOAD);
  assert.equal(overload.today, "2026-11-20");
  assert.equal(overload.items.length, 250);

  const uniqueIds = new Set(overload.items.map((item) => item.id));
  assert.equal(uniqueIds.size, 250);

  // Verify overload preserves valid status, priority, client, and owner references.
  for (const item of overload.items) {
    assert.ok(STATUS_LIST.includes(item.status));
    assert.ok(item.owners.length >= 1);
    assert.ok(overload.directory.getBrands(item.client).includes(item.brand));
  }
});

test("directory: resolves single and multiple owners and client brands", async () => {
  const rawDirectory = await readLocalJson("data/people-and-clients.json");
  const directory = createDirectory(rawDirectory);

  assert.deepEqual(directory.getPerson("RM"), {
    initials: "RM",
    name: "Riya Menon",
    role: "Producer",
  });
  assert.equal(directory.formatOwnerNames(["MK", "AK"]), "Mihir Kapoor, Arjun Kale");
  assert.deepEqual(directory.getBrands("Sunrise Foods"), ["Sunrise Chai", "Sunrise Oats"]);
});

test("derive & summary: verifies exact counts and business rules against real JSON", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const summary = computeSummary(derived, data.directory);

  assert.equal(summary.total, 50);
  assert.equal(summary.open, 41);
  assert.equal(summary.done, 9);
  assert.equal(summary.internalOpen, 33);
  assert.equal(summary.waitingOnClient, 8);
  assert.equal(summary.overdue, 10);
  assert.equal(summary.dueToday, 5);
  assert.equal(summary.blocked, 4);
  assert.equal(summary.urgent, 5);

  assert.deepEqual(summary.byStatus, {
    todo: 15,
    in_progress: 14,
    client_review: 8,
    blocked: 4,
    done: 9,
  });

  // Independent multi-indicators: WRD-128 is both overdue and blocked.
  const wrd128 = derived.find((item) => item.id === "WRD-128");
  assert.equal(wrd128.isOverdue, true);
  assert.equal(wrd128.isBlocked, true);
  assert.equal(wrd128.isInternalWork, true);
  assert.deepEqual(wrd128.indicators, [INDICATORS.OVERDUE, INDICATORS.BLOCKED]);

  // Overdue client_review item (WRD-104) is counted in BOTH overdue and waitingOnClient,
  // but is NOT internal production work.
  const wrd104 = derived.find((item) => item.id === "WRD-104");
  assert.equal(wrd104.isOverdue, true);
  assert.equal(wrd104.isWaitingOnClient, true);
  assert.equal(wrd104.isInternalWork, false);
  assert.equal(wrd104.isUrgent, true);
  assert.deepEqual(wrd104.indicators, [
    INDICATORS.OVERDUE,
    INDICATORS.WAITING_ON_CLIENT,
    INDICATORS.URGENT,
  ]);

  // Done urgent items (WRD-127, WRD-134) must not count as open/urgent/overdue work.
  const wrd127 = derived.find((item) => item.id === "WRD-127");
  assert.equal(wrd127.isDone, true);
  assert.equal(wrd127.isOpen, false);
  assert.equal(wrd127.isUrgent, false);
  assert.deepEqual(wrd127.indicators, []);

  // Multi-owner workload counts credit every owner on a shared job.
  assert.equal(summary.byOwner.SD.open, 12);
  assert.equal(summary.byOwner.MK.open, 11);
  assert.equal(summary.byOwner.PS.open, 8);
  assert.equal(summary.byOwner.NV.open, 8);
  assert.equal(summary.byOwner.JT.open, 7);
  assert.equal(summary.byOwner.RM.open, 4);
  assert.equal(summary.byOwner.AK.open, 4);
});

test("grouping: each item appears exactly once in normal, empty, and overload states", async () => {
  for (const state of [DEMO_STATES.NORMAL, DEMO_STATES.EMPTY, DEMO_STATES.OVERLOAD]) {
    const data = await loadStudioData({ state, fetchJson: readLocalJson });
    const derived = deriveWorkItems(data.items, data.today, data.directory);
    const groups = groupWorkItems(derived);

    assert.equal(groups.length, 4);
    const flattenedIds = groups.flatMap((group) => group.items.map((item) => item.id));
    assert.equal(flattenedIds.length, derived.length);
    assert.equal(new Set(flattenedIds).size, derived.length);

    // Waiting-on-client group only holds non-critical client_review jobs (not internal work).
    const waitingGroup = groups.find((g) => g.key === TRIAGE_GROUPS.WAITING_ON_CLIENT);
    for (const item of waitingGroup.items) {
      assert.equal(item.status, STATUSES.CLIENT_REVIEW);
      assert.equal(item.isInternalWork, false);
    }
  }
});

test("filters & sorting: summary counts and filters match 1-to-1 and support all dimensions", async () => {
  const data = await loadStudioData({ state: DEMO_STATES.NORMAL, fetchJson: readLocalJson });
  const derived = deriveWorkItems(data.items, data.today, data.directory);
  const summary = computeSummary(derived, data.directory);

  // Quick filters must match summary counts exactly.
  const quickFilterPairs = [
    [QUICK_FILTERS.OPEN, summary.open],
    [QUICK_FILTERS.INTERNAL_OPEN, summary.internalOpen],
    [QUICK_FILTERS.OVERDUE, summary.overdue],
    [QUICK_FILTERS.DUE_TODAY, summary.dueToday],
    [QUICK_FILTERS.BLOCKED, summary.blocked],
    [QUICK_FILTERS.WAITING_ON_CLIENT, summary.waitingOnClient],
    [QUICK_FILTERS.URGENT, summary.urgent],
    [QUICK_FILTERS.DONE, summary.done],
  ];

  for (const [quickFilter, expectedCount] of quickFilterPairs) {
    const result = filterWorkItems(derived, { quickFilter });
    assert.equal(result.length, expectedCount, `Mismatch for quickFilter=${quickFilter}`);
  }

  // Status filter across all five statuses.
  for (const status of STATUS_LIST) {
    const result = filterWorkItems(derived, { status });
    assert.equal(result.length, summary.byStatus[status]);
  }

  // Regression: selecting only status=blocked returns all 4 blocked records and matches Blocked tile.
  const blockedOnly = filterWorkItems(derived, { status: STATUSES.BLOCKED });
  assert.deepEqual(
    blockedOnly.map((item) => item.id),
    ["WRD-113", "WRD-120", "WRD-121", "WRD-128"]
  );
  assert.equal(blockedOnly.length, summary.blocked);
  assert.equal(
    filterWorkItems(derived, { quickFilter: QUICK_FILTERS.BLOCKED }).length,
    blockedOnly.length
  );
  // Combining client=Bloom Skincare with status=blocked narrows to 2 records.
  assert.deepEqual(
    filterWorkItems(derived, { client: "Bloom Skincare", status: STATUSES.BLOCKED }).map(
      (item) => item.id
    ),
    ["WRD-121", "WRD-128"]
  );

  // Client & brand filters.
  assert.equal(filterWorkItems(derived, { client: "Bloom Skincare" }).length, 10);
  assert.equal(
    filterWorkItems(derived, { client: "Bloom Skincare", brand: "Bloom Glow" }).length,
    2
  );

  // Owner filter matches multi-owner items (WRD-128 has ["MK", "AK"]).
  const akItems = filterWorkItems(derived, { owner: "AK" });
  assert.ok(akItems.some((item) => item.id === "WRD-128"));
  assert.equal(akItems.length, summary.byOwner.AK.total);

  // Search matches IDs, titles, and full owner names from directory.
  assert.equal(filterWorkItems(derived, { search: "WRD-104" }).length, 1);
  assert.equal(filterWorkItems(derived, { search: "Riya Menon" }).length, summary.byOwner.RM.total);

  // Sorting does not mutate input and orders triage/due/priority properly.
  const originalOrder = derived.map((item) => item.id);
  const triageSorted = sortWorkItems(derived, SORT_OPTIONS.TRIAGE);
  assert.deepEqual(
    derived.map((item) => item.id),
    originalOrder
  );
  // WRD-128 is overdue + blocked so it leads triage sort.
  assert.equal(triageSorted[0].id, "WRD-128");
  // Done items appear at the tail of triage and due_asc sorts.
  assert.equal(triageSorted[triageSorted.length - 1].isDone, true);

  const dueAsc = sortWorkItems(derived, SORT_OPTIONS.DUE_ASC);
  assert.equal(dueAsc[0].due, "2026-11-16");

  // Full view query pipeline respects hideDone without breaking explicit done view.
  const openView = selectWorkView(derived, createFilters({ hideDone: true }), data.directory);
  assert.equal(openView.items.length, 41);
  assert.equal(openView.filteredSummary.done, 0);

  const explicitDoneView = selectWorkView(
    derived,
    createFilters({ hideDone: true, status: STATUSES.DONE }),
    data.directory
  );
  assert.equal(explicitDoneView.items.length, 9);

  // Stage filtering and additional sort modes.
  const deliveries = filterWorkItems(derived, { stage: "deliveries" });
  assert.equal(deliveries.length, 6);
  const shoots = filterWorkItems(derived, { stage: "shoots" });
  assert.equal(shoots.length, 13);

  const byPriority = sortWorkItems(derived, SORT_OPTIONS.PRIORITY);
  assert.equal(byPriority[0].priority, "urgent");
  assert.equal(byPriority[0].isOpen, true);

  const byClient = sortWorkItems(derived, SORT_OPTIONS.CLIENT);
  assert.equal(byClient[0].client, "Bloom Skincare");

  const dueDesc = sortWorkItems(derived, SORT_OPTIONS.DUE_DESC);
  assert.equal(dueDesc[0].due, "2026-12-06");

  // Default state fallback without window works cleanly.
  const defaultLoad = await loadStudioData({ fetchJson: readLocalJson });
  assert.equal(defaultLoad.state, DEMO_STATES.NORMAL);
  assert.equal(defaultLoad.items.length, 50);

  // Overload end-to-end query check.
  const overloadData = await loadStudioData({ state: DEMO_STATES.OVERLOAD, fetchJson: readLocalJson });
  const overloadDerived = deriveWorkItems(overloadData.items, overloadData.today, overloadData.directory);
  const overloadView = selectWorkView(overloadDerived, createFilters(), overloadData.directory);
  assert.equal(overloadView.totalSummary.total, 250);
  assert.equal(overloadView.totalSummary.done, 45);
  assert.equal(overloadView.totalSummary.waitingOnClient, 40);
  assert.equal(overloadView.totalSummary.blocked, 20);
});
