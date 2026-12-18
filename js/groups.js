// Stage 3 display grouping built strictly on top of Stage 1 derived items and triage flags.
// Guarantees every item appears in exactly one of the six collapsible sections.

import { TRIAGE_GROUPS } from "./constants.js";

export const DISPLAY_GROUPS = Object.freeze({
  ATTENTION: "attention",
  WAITING_ON_CLIENT: "waiting_on_client",
  DUE_TODAY: "due_today",
  UPCOMING: "upcoming",
  LATER: "later",
  DONE: "done",
});

export const DISPLAY_GROUP_ORDER = Object.freeze([
  DISPLAY_GROUPS.ATTENTION,
  DISPLAY_GROUPS.WAITING_ON_CLIENT,
  DISPLAY_GROUPS.DUE_TODAY,
  DISPLAY_GROUPS.UPCOMING,
  DISPLAY_GROUPS.LATER,
  DISPLAY_GROUPS.DONE,
]);

export const DISPLAY_GROUP_META = Object.freeze({
  [DISPLAY_GROUPS.ATTENTION]: Object.freeze({
    label: "Needs attention",
    description: "Overdue or blocked jobs requiring immediate action",
    tone: "critical",
  }),
  [DISPLAY_GROUPS.WAITING_ON_CLIENT]: Object.freeze({
    label: "Waiting on client",
    description: "Client review queue — external sign-off pending",
    tone: "waiting",
  }),
  [DISPLAY_GROUPS.DUE_TODAY]: Object.freeze({
    label: "Due today",
    description: "Internal production deliverables due on the reference date",
    tone: "today",
  }),
  [DISPLAY_GROUPS.UPCOMING]: Object.freeze({
    label: "Upcoming",
    description: "Internal work due within the next 7 days",
    tone: "upcoming",
  }),
  [DISPLAY_GROUPS.LATER]: Object.freeze({
    label: "Later",
    description: "Scheduled beyond 7 days",
    tone: "later",
  }),
  [DISPLAY_GROUPS.DONE]: Object.freeze({
    label: "Completed",
    description: "Finished deliverables",
    tone: "done",
  }),
});

/**
 * Maps a Stage 1 derived item into one of the six Stage 3 collapsible groups
 * by reusing Stage 1's `group`, `isDone`, `isOverdue`, `isBlocked`, `isWaitingOnClient`,
 * `isDueToday`, and `daysDelta` fields.
 */
export function assignDisplayGroup(item) {
  if (item.group === TRIAGE_GROUPS.DONE || item.isDone) {
    return DISPLAY_GROUPS.DONE;
  }
  if (item.isOverdue || item.isBlocked) {
    return DISPLAY_GROUPS.ATTENTION;
  }
  if (item.group === TRIAGE_GROUPS.WAITING_ON_CLIENT || item.isWaitingOnClient) {
    return DISPLAY_GROUPS.WAITING_ON_CLIENT;
  }
  if (item.group === TRIAGE_GROUPS.ATTENTION && item.isDueToday) {
    return DISPLAY_GROUPS.DUE_TODAY;
  }
  if (item.daysDelta <= 7) {
    return DISPLAY_GROUPS.UPCOMING;
  }
  return DISPLAY_GROUPS.LATER;
}

/**
 * Partitions derived items into the 6 ordered display groups without duplicates.
 */
export function groupForDisplay(derivedItems) {
  const buckets = new Map(
    DISPLAY_GROUP_ORDER.map((key) => [
      key,
      {
        key,
        ...DISPLAY_GROUP_META[key],
        items: [],
      },
    ])
  );

  for (const item of derivedItems) {
    const key = assignDisplayGroup(item);
    buckets.get(key).items.push(item);
  }

  return DISPLAY_GROUP_ORDER.map((key) => {
    const group = buckets.get(key);
    return {
      ...group,
      count: group.items.length,
    };
  });
}
