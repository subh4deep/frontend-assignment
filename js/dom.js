// Small DOM & formatting helpers for safe HTML rendering and filter state checks.

import { DEFAULT_FILTERS } from "./filters.js";

const ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

export function hasActiveFilters(filters) {
  return (
    Boolean(filters.search && filters.search.trim()) ||
    filters.client !== DEFAULT_FILTERS.client ||
    filters.brand !== DEFAULT_FILTERS.brand ||
    filters.owner !== DEFAULT_FILTERS.owner ||
    filters.status !== DEFAULT_FILTERS.status ||
    filters.priority !== DEFAULT_FILTERS.priority ||
    filters.stage !== DEFAULT_FILTERS.stage ||
    filters.quickFilter !== DEFAULT_FILTERS.quickFilter ||
    filters.hideDone !== DEFAULT_FILTERS.hideDone ||
    filters.sortBy !== DEFAULT_FILTERS.sortBy
  );
}
