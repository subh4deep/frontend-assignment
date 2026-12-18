// Data loading, URL demo state parsing (?state=normal|empty|overload), and demo dataset builders.

import { DEMO_STATES, OVERLOAD_MULTIPLIER } from "./constants.js";
import { addDays } from "./dates.js";
import { createDirectory } from "./directory.js";

const VALID_DEMO_STATES = new Set(Object.values(DEMO_STATES));

/**
 * Resolves a demo state from a URL query string, URLSearchParams, or raw value.
 * Defaults to "normal" for missing or unrecognized values.
 */
export function parseDemoState(input) {
  let raw = input;

  if (input === undefined && typeof window !== "undefined" && window.location) {
    raw = window.location.search;
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("?") || trimmed.includes("=")) {
      const params = new URLSearchParams(trimmed.startsWith("?") ? trimmed : `?${trimmed}`);
      raw = params.get("state");
    } else {
      raw = trimmed;
    }
  } else if (raw instanceof URLSearchParams) {
    raw = raw.get("state");
  }

  const normalized = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return VALID_DEMO_STATES.has(normalized) ? normalized : DEMO_STATES.NORMAL;
}

/**
 * Convenience helper for reading `?state=...` from a location-like object or global window.
 */
export function getDemoStateFromUrl(searchString) {
  return parseDemoState(searchString);
}

/**
 * Deterministically builds a 5x overloaded dataset (250 items for 50 base items)
 * with unique sequential IDs and slight deterministic date offsets across batches.
 */
export function buildOverloadItems(baseItems, multiplier = OVERLOAD_MULTIPLIER) {
  if (!Array.isArray(baseItems) || baseItems.length === 0) {
    return [];
  }

  const batchDayOffsets = [0, 1, -1, 3, 5];
  const result = [];

  // Find highest numeric suffix in base IDs (e.g. WRD-150 -> 150) to guarantee unique IDs.
  let nextNumericId = baseItems.reduce((max, item) => {
    const match = /(\d+)$/.exec(item.id || "");
    const num = match ? Number(match[1]) : 0;
    return Math.max(max, num);
  }, 100) + 1;

  for (let batch = 0; batch < multiplier; batch += 1) {
    const dayOffset = batchDayOffsets[batch % batchDayOffsets.length];

    for (let index = 0; index < baseItems.length; index += 1) {
      const source = baseItems[index];
      if (batch === 0) {
        result.push({
          ...source,
          owners: [...source.owners],
        });
        continue;
      }

      const id = `WRD-${nextNumericId}`;
      nextNumericId += 1;

      result.push({
        ...source,
        id,
        title: `${source.title} (Batch ${batch + 1})`,
        owners: [...source.owners],
        due: addDays(source.due, dayOffset),
      });
    }
  }

  return result;
}

/**
 * Applies a demo state ("normal" | "empty" | "overload") to the loaded work-items payload.
 */
export function applyDemoState(rawWorkData, state = DEMO_STATES.NORMAL) {
  const resolvedState = parseDemoState(state);
  const today = rawWorkData?.today;
  const baseItems = Array.isArray(rawWorkData?.items) ? rawWorkData.items : [];

  if (resolvedState === DEMO_STATES.EMPTY) {
    return {
      state: DEMO_STATES.EMPTY,
      today,
      items: [],
    };
  }

  if (resolvedState === DEMO_STATES.OVERLOAD) {
    return {
      state: DEMO_STATES.OVERLOAD,
      today,
      items: buildOverloadItems(baseItems, OVERLOAD_MULTIPLIER),
    };
  }

  return {
    state: DEMO_STATES.NORMAL,
    today,
    items: baseItems.map((item) => ({
      ...item,
      owners: [...item.owners],
    })),
  };
}

/**
 * Default browser JSON loader using `fetch`.
 */
export async function defaultFetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

/**
 * Loads both `data/work-items.json` and `data/people-and-clients.json`,
 * applies the active demo state, and returns `{ state, today, items, directory }`.
 */
export async function loadStudioData({
  state,
  workItemsUrl = "data/work-items.json",
  directoryUrl = "data/people-and-clients.json",
  fetchJson = defaultFetchJson,
} = {}) {
  const resolvedState = state !== undefined ? parseDemoState(state) : getDemoStateFromUrl();

  const [rawWorkData, rawDirectoryData] = await Promise.all([
    fetchJson(workItemsUrl),
    fetchJson(directoryUrl),
  ]);

  const dataset = applyDemoState(rawWorkData, resolvedState);
  const directory = createDirectory(rawDirectoryData);

  return {
    state: dataset.state,
    today: dataset.today,
    items: dataset.items,
    directory,
  };
}
