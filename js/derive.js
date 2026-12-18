// Pure derived-state calculations: indicators, triage grouping, and summary counts.

import {
  INDICATORS,
  PRIORITIES,
  PRIORITY_RANK,
  STAGES,
  STATUSES,
  TRIAGE_GROUPS,
  TRIAGE_GROUP_LABELS,
  TRIAGE_GROUP_ORDER,
  TYPE_TO_STAGE,
} from "./constants.js";
import { getDueMeta } from "./dates.js";

/**
 * Assigns each item to exactly one primary triage group.
 * - Completed items go to `done`.
 * - Critical items (overdue, blocked, or due today) go to `attention`.
 * - Remaining `client_review` items go to `waiting_on_client` (separate from internal production).
 * - Remaining open internal items (`todo`, `in_progress`) go to `active_work`.
 */
export function assignTriageGroup({ isDone, isOverdue, isBlocked, isDueToday, isWaitingOnClient }) {
  if (isDone) {
    return TRIAGE_GROUPS.DONE;
  }
  if (isOverdue || isBlocked || isDueToday) {
    return TRIAGE_GROUPS.ATTENTION;
  }
  if (isWaitingOnClient) {
    return TRIAGE_GROUPS.WAITING_ON_CLIENT;
  }
  return TRIAGE_GROUPS.ACTIVE_WORK;
}

/**
 * Computes a deterministic severity rank (lower = more urgent) for triage sorting.
 */
function computeTriageWeight({ isDone, isBlocked, isOverdue, isDueToday, priority }) {
  if (isDone) {
    return 100;
  }
  if (isOverdue && isBlocked) {
    return 0;
  }
  if (isOverdue && priority === PRIORITIES.URGENT) {
    return 1;
  }
  if (isOverdue) {
    return 2;
  }
  if (isBlocked) {
    return 3;
  }
  if (isDueToday) {
    return 4;
  }
  if (priority === PRIORITIES.URGENT) {
    return 5;
  }
  if (priority === PRIORITIES.HIGH) {
    return 6;
  }
  if (priority === PRIORITIES.NORMAL) {
    return 7;
  }
  return 8;
}

/**
 * Enriches a raw work item with independent condition flags, relative due metadata,
 * resolved owner profiles, stage classification, and its single primary triage group.
 */
export function deriveItem(item, today, directory) {
  const isDone = item.status === STATUSES.DONE;
  const isOpen = !isDone;
  const isBlocked = item.status === STATUSES.BLOCKED;
  const isWaitingOnClient = item.status === STATUSES.CLIENT_REVIEW;
  const isInternalWork = isOpen && !isWaitingOnClient;
  const isInProgress = item.status === STATUSES.IN_PROGRESS;
  const isTodo = item.status === STATUSES.TODO;

  const dueMeta = getDueMeta(item.due, today, { isDone });
  const isOverdue = isOpen && dueMeta.isOverdue;
  const isDueToday = isOpen && dueMeta.isDueToday;
  const isUrgent = isOpen && item.priority === PRIORITIES.URGENT;
  const isHighPriority = isOpen && item.priority === PRIORITIES.HIGH;

  // Independent indicators: a single job can carry multiple active flags simultaneously.
  const indicators = [];
  if (isOverdue) indicators.push(INDICATORS.OVERDUE);
  if (isBlocked) indicators.push(INDICATORS.BLOCKED);
  if (isDueToday) indicators.push(INDICATORS.DUE_TODAY);
  if (isWaitingOnClient) indicators.push(INDICATORS.WAITING_ON_CLIENT);
  if (isUrgent) indicators.push(INDICATORS.URGENT);

  const owners = Array.isArray(item.owners) ? [...item.owners] : [];
  const ownerProfiles = directory
    ? directory.resolveOwners(owners)
    : owners.map((initials) => ({ initials, name: initials, role: "Unassigned role" }));

  const stage = TYPE_TO_STAGE[item.type] || STAGES.OTHER;
  const group = assignTriageGroup({
    isDone,
    isOverdue,
    isBlocked,
    isDueToday,
    isWaitingOnClient,
  });
  const triageWeight = computeTriageWeight({
    isDone,
    isBlocked,
    isOverdue,
    isDueToday,
    priority: item.priority,
  });

  return {
    ...item,
    owners,
    ownerProfiles,
    stage,
    daysDelta: dueMeta.daysDelta,
    dueShort: dueMeta.shortDate,
    dueRelative: dueMeta.relativeLabel,
    isDone,
    isOpen,
    isBlocked,
    isWaitingOnClient,
    isInternalWork,
    isInProgress,
    isTodo,
    isOverdue,
    isDueToday,
    isDueSoon: isOpen && dueMeta.isDueSoon,
    isUrgent,
    isHighPriority,
    priorityRank: PRIORITY_RANK[item.priority] ?? 99,
    triageWeight,
    indicators,
    group,
  };
}

/**
 * Derives enriched work items for an entire list against `today`.
 */
export function deriveWorkItems(items, today, directory) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => deriveItem(item, today, directory));
}

function createEmptyBucket(extra = {}) {
  return {
    ...extra,
    total: 0,
    open: 0,
    internalOpen: 0,
    done: 0,
    overdue: 0,
    dueToday: 0,
    blocked: 0,
    waitingOnClient: 0,
    urgent: 0,
  };
}

function incrementBucket(bucket, item) {
  bucket.total += 1;
  if (item.isOpen) bucket.open += 1;
  if (item.isInternalWork) bucket.internalOpen += 1;
  if (item.isDone) bucket.done += 1;
  if (item.isOverdue) bucket.overdue += 1;
  if (item.isDueToday) bucket.dueToday += 1;
  if (item.isBlocked) bucket.blocked += 1;
  if (item.isWaitingOnClient) bucket.waitingOnClient += 1;
  if (item.isUrgent) bucket.urgent += 1;
}

/**
 * Computes consistent summary counts using the exact same boolean predicates as filtering.
 * - `overdue` includes overdue `client_review` jobs.
 * - `waitingOnClient` remains separate from `overdue` (counts all `client_review` jobs).
 * - `done` jobs never count as open work (`open`, `overdue`, `dueToday`, `urgent`, `internalOpen`).
 * - Multiple owners increment each listed owner's workload count.
 */
export function computeSummary(derivedItems, directory) {
  const summary = {
    total: 0,
    open: 0,
    internalOpen: 0,
    done: 0,
    overdue: 0,
    dueToday: 0,
    blocked: 0,
    waitingOnClient: 0,
    urgent: 0,
    byStatus: {
      [STATUSES.TODO]: 0,
      [STATUSES.IN_PROGRESS]: 0,
      [STATUSES.CLIENT_REVIEW]: 0,
      [STATUSES.BLOCKED]: 0,
      [STATUSES.DONE]: 0,
    },
    byPriority: {
      [PRIORITIES.URGENT]: 0,
      [PRIORITIES.HIGH]: 0,
      [PRIORITIES.NORMAL]: 0,
      [PRIORITIES.LOW]: 0,
    },
    openByPriority: {
      [PRIORITIES.URGENT]: 0,
      [PRIORITIES.HIGH]: 0,
      [PRIORITIES.NORMAL]: 0,
      [PRIORITIES.LOW]: 0,
    },
    byGroup: {
      [TRIAGE_GROUPS.ATTENTION]: 0,
      [TRIAGE_GROUPS.WAITING_ON_CLIENT]: 0,
      [TRIAGE_GROUPS.ACTIVE_WORK]: 0,
      [TRIAGE_GROUPS.DONE]: 0,
    },
    byClient: {},
    byOwner: {},
  };

  if (directory) {
    for (const client of directory.clients) {
      summary.byClient[client.name] = createEmptyBucket({ name: client.name });
    }
    for (const person of directory.people) {
      summary.byOwner[person.initials] = createEmptyBucket({
        initials: person.initials,
        name: person.name,
        role: person.role,
      });
    }
  }

  for (const item of derivedItems) {
    incrementBucket(summary, item);

    if (Object.hasOwn(summary.byStatus, item.status)) {
      summary.byStatus[item.status] += 1;
    }
    if (Object.hasOwn(summary.byPriority, item.priority)) {
      summary.byPriority[item.priority] += 1;
      if (item.isOpen) {
        summary.openByPriority[item.priority] += 1;
      }
    }
    if (Object.hasOwn(summary.byGroup, item.group)) {
      summary.byGroup[item.group] += 1;
    }

    if (!summary.byClient[item.client]) {
      summary.byClient[item.client] = createEmptyBucket({ name: item.client });
    }
    incrementBucket(summary.byClient[item.client], item);

    for (const initials of item.owners) {
      if (!summary.byOwner[initials]) {
        const profile = directory ? directory.getPerson(initials) : { initials, name: initials, role: "Unassigned role" };
        summary.byOwner[initials] = createEmptyBucket({
          initials,
          name: profile.name,
          role: profile.role,
        });
      }
      incrementBucket(summary.byOwner[initials], item);
    }
  }

  return summary;
}

/**
 * Groups derived items into mutually exclusive triage sections in fixed order.
 * Every item in `derivedItems` appears in exactly one group.
 */
export function groupWorkItems(derivedItems) {
  const buckets = new Map(
    TRIAGE_GROUP_ORDER.map((key) => [
      key,
      {
        key,
        label: TRIAGE_GROUP_LABELS[key],
        items: [],
      },
    ])
  );

  for (const item of derivedItems) {
    const bucket = buckets.get(item.group) || buckets.get(TRIAGE_GROUPS.ACTIVE_WORK);
    bucket.items.push(item);
  }

  return TRIAGE_GROUP_ORDER.map((key) => {
    const group = buckets.get(key);
    return {
      ...group,
      count: group.items.length,
    };
  });
}
