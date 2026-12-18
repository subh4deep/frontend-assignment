// Filtering, search, and sorting logic aligned 1-to-1 with derived summary predicates.

import { QUICK_FILTERS, SORT_OPTIONS } from "./constants.js";
import { computeSummary, groupWorkItems } from "./derive.js";

export const DEFAULT_FILTERS = Object.freeze({
  search: "",
  client: "all",
  brand: "all",
  owner: "all",
  status: "all",
  priority: "all",
  stage: "all",
  quickFilter: QUICK_FILTERS.ALL,
  hideDone: false,
  sortBy: SORT_OPTIONS.TRIAGE,
});

export function createFilters(overrides = {}) {
  return {
    ...DEFAULT_FILTERS,
    ...overrides,
  };
}

/**
 * Matches a quick filter predicate using the exact same boolean flags as `computeSummary`.
 */
export function matchesQuickFilter(item, quickFilter = QUICK_FILTERS.ALL) {
  switch (quickFilter) {
    case QUICK_FILTERS.ALL:
      return true;
    case QUICK_FILTERS.OPEN:
      return item.isOpen;
    case QUICK_FILTERS.INTERNAL_OPEN:
      return item.isInternalWork;
    case QUICK_FILTERS.OVERDUE:
      return item.isOverdue;
    case QUICK_FILTERS.DUE_TODAY:
      return item.isDueToday;
    case QUICK_FILTERS.BLOCKED:
      return item.isBlocked;
    case QUICK_FILTERS.WAITING_ON_CLIENT:
      return item.isWaitingOnClient;
    case QUICK_FILTERS.URGENT:
      return item.isUrgent;
    case QUICK_FILTERS.DONE:
      return item.isDone;
    default:
      return true;
  }
}

/**
 * Case-insensitive search across ID, title, client, brand, type, owner initials, and full names.
 */
export function matchesSearch(item, query) {
  const trimmed = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!trimmed) {
    return true;
  }

  const fields = [
    item.id,
    item.title,
    item.client,
    item.brand,
    item.type,
    ...(item.owners || []),
    ...(item.ownerProfiles || []).flatMap((person) => [person.name, person.role]),
  ];

  return fields.some((value) => String(value || "").toLowerCase().includes(trimmed));
}

/**
 * Filters derived work items against all active filter criteria.
 */
export function filterWorkItems(derivedItems, filters = DEFAULT_FILTERS) {
  const active = createFilters(filters);

  return derivedItems.filter((item) => {
    if (active.client !== "all" && item.client !== active.client) {
      return false;
    }
    if (active.brand !== "all" && item.brand !== active.brand) {
      return false;
    }
    if (active.owner !== "all" && !item.owners.includes(active.owner)) {
      return false;
    }
    if (active.status !== "all" && item.status !== active.status) {
      return false;
    }
    if (active.priority !== "all" && item.priority !== active.priority) {
      return false;
    }
    if (active.stage !== "all" && item.stage !== active.stage) {
      return false;
    }
    if (!matchesQuickFilter(item, active.quickFilter)) {
      return false;
    }
    if (
      active.hideDone &&
      active.status !== "done" &&
      active.quickFilter !== QUICK_FILTERS.DONE &&
      item.isDone
    ) {
      return false;
    }
    if (!matchesSearch(item, active.search)) {
      return false;
    }
    return true;
  });
}

function compareIds(a, b) {
  const matchA = /(\d+)$/.exec(a.id || "");
  const matchB = /(\d+)$/.exec(b.id || "");
  if (matchA && matchB) {
    const diff = Number(matchA[1]) - Number(matchB[1]);
    if (diff !== 0) return diff;
  }
  return String(a.id).localeCompare(String(b.id));
}

/**
 * Returns a new sorted array of derived items without mutating the input array.
 */
export function sortWorkItems(derivedItems, sortBy = SORT_OPTIONS.TRIAGE) {
  const copy = [...derivedItems];

  copy.sort((a, b) => {
    switch (sortBy) {
      case SORT_OPTIONS.DUE_ASC: {
        if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
        if (a.daysDelta !== b.daysDelta) return a.daysDelta - b.daysDelta;
        if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
        return compareIds(a, b);
      }
      case SORT_OPTIONS.DUE_DESC: {
        if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
        if (a.daysDelta !== b.daysDelta) return b.daysDelta - a.daysDelta;
        if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
        return compareIds(a, b);
      }
      case SORT_OPTIONS.PRIORITY: {
        if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
        if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
        if (a.daysDelta !== b.daysDelta) return a.daysDelta - b.daysDelta;
        return compareIds(a, b);
      }
      case SORT_OPTIONS.TITLE: {
        const titleCmp = a.title.localeCompare(b.title);
        if (titleCmp !== 0) return titleCmp;
        if (a.daysDelta !== b.daysDelta) return a.daysDelta - b.daysDelta;
        return compareIds(a, b);
      }
      case SORT_OPTIONS.CLIENT: {
        const clientCmp = a.client.localeCompare(b.client);
        if (clientCmp !== 0) return clientCmp;
        if (a.triageWeight !== b.triageWeight) return a.triageWeight - b.triageWeight;
        if (a.daysDelta !== b.daysDelta) return a.daysDelta - b.daysDelta;
        return compareIds(a, b);
      }
      case SORT_OPTIONS.ID:
        return compareIds(a, b);
      case SORT_OPTIONS.TRIAGE:
      default: {
        if (a.triageWeight !== b.triageWeight) return a.triageWeight - b.triageWeight;
        if (a.daysDelta !== b.daysDelta) return a.daysDelta - b.daysDelta;
        if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
        return compareIds(a, b);
      }
    }
  });

  return copy;
}

/**
 * Runs the full data-layer query pipeline: filter -> sort -> group -> summaries.
 */
export function selectWorkView(derivedItems, filters = DEFAULT_FILTERS, directory = null) {
  const active = createFilters(filters);
  const filtered = filterWorkItems(derivedItems, active);
  const items = sortWorkItems(filtered, active.sortBy);
  const groups = groupWorkItems(items);
  const filteredSummary = computeSummary(items, directory);
  const totalSummary = computeSummary(derivedItems, directory);

  return {
    filters: active,
    items,
    groups,
    filteredSummary,
    totalSummary,
  };
}
