// Shared constants, enums, labels, and mappings for the studio work tracker.

export const STATUSES = Object.freeze({
  TODO: "todo",
  IN_PROGRESS: "in_progress",
  CLIENT_REVIEW: "client_review",
  BLOCKED: "blocked",
  DONE: "done",
});

export const STATUS_LIST = Object.freeze([
  STATUSES.TODO,
  STATUSES.IN_PROGRESS,
  STATUSES.CLIENT_REVIEW,
  STATUSES.BLOCKED,
  STATUSES.DONE,
]);

export const STATUS_LABELS = Object.freeze({
  [STATUSES.TODO]: "To do",
  [STATUSES.IN_PROGRESS]: "In progress",
  [STATUSES.CLIENT_REVIEW]: "Client review",
  [STATUSES.BLOCKED]: "Blocked",
  [STATUSES.DONE]: "Done",
});

export const PRIORITIES = Object.freeze({
  URGENT: "urgent",
  HIGH: "high",
  NORMAL: "normal",
  LOW: "low",
});

export const PRIORITY_LIST = Object.freeze([
  PRIORITIES.URGENT,
  PRIORITIES.HIGH,
  PRIORITIES.NORMAL,
  PRIORITIES.LOW,
]);

export const PRIORITY_RANK = Object.freeze({
  [PRIORITIES.URGENT]: 0,
  [PRIORITIES.HIGH]: 1,
  [PRIORITIES.NORMAL]: 2,
  [PRIORITIES.LOW]: 3,
});

export const PRIORITY_LABELS = Object.freeze({
  [PRIORITIES.URGENT]: "Urgent",
  [PRIORITIES.HIGH]: "High",
  [PRIORITIES.NORMAL]: "Normal",
  [PRIORITIES.LOW]: "Low",
});

export const STAGES = Object.freeze({
  SHOOTS: "shoots",
  POST: "post",
  DELIVERIES: "deliveries",
  OTHER: "other",
});

export const STAGE_LABELS = Object.freeze({
  [STAGES.SHOOTS]: "Pre-production & Shoots",
  [STAGES.POST]: "Post-production",
  [STAGES.DELIVERIES]: "Deliveries",
  [STAGES.OTHER]: "Other",
});

export const TYPE_TO_STAGE = Object.freeze({
  "Shoot Prep": STAGES.SHOOTS,
  "Script": STAGES.SHOOTS,
  "Storyboard": STAGES.SHOOTS,
  "Offline Cut": STAGES.POST,
  "Online Cut": STAGES.POST,
  "Colour Grade": STAGES.POST,
  "Sound Mix": STAGES.POST,
  "Edit Feedback": STAGES.POST,
  "Thumbnail": STAGES.POST,
  "Caption Copy": STAGES.POST,
  "Final Delivery": STAGES.DELIVERIES,
});

export const INDICATORS = Object.freeze({
  OVERDUE: "overdue",
  BLOCKED: "blocked",
  DUE_TODAY: "due_today",
  WAITING_ON_CLIENT: "waiting_on_client",
  URGENT: "urgent",
});

export const INDICATOR_LABELS = Object.freeze({
  [INDICATORS.OVERDUE]: "Overdue",
  [INDICATORS.BLOCKED]: "Blocked",
  [INDICATORS.DUE_TODAY]: "Due today",
  [INDICATORS.WAITING_ON_CLIENT]: "Waiting on client",
  [INDICATORS.URGENT]: "Urgent",
});

export const TRIAGE_GROUPS = Object.freeze({
  ATTENTION: "attention",
  WAITING_ON_CLIENT: "waiting_on_client",
  ACTIVE_WORK: "active_work",
  DONE: "done",
});

export const TRIAGE_GROUP_ORDER = Object.freeze([
  TRIAGE_GROUPS.ATTENTION,
  TRIAGE_GROUPS.WAITING_ON_CLIENT,
  TRIAGE_GROUPS.ACTIVE_WORK,
  TRIAGE_GROUPS.DONE,
]);

export const TRIAGE_GROUP_LABELS = Object.freeze({
  [TRIAGE_GROUPS.ATTENTION]: "Needs attention",
  [TRIAGE_GROUPS.WAITING_ON_CLIENT]: "Waiting on client",
  [TRIAGE_GROUPS.ACTIVE_WORK]: "Active production",
  [TRIAGE_GROUPS.DONE]: "Completed",
});

export const DEMO_STATES = Object.freeze({
  NORMAL: "normal",
  EMPTY: "empty",
  OVERLOAD: "overload",
});

export const OVERLOAD_MULTIPLIER = 5;

export const QUICK_FILTERS = Object.freeze({
  ALL: "all",
  OPEN: "open",
  INTERNAL_OPEN: "internal_open",
  OVERDUE: "overdue",
  DUE_TODAY: "due_today",
  BLOCKED: "blocked",
  WAITING_ON_CLIENT: "waiting_on_client",
  URGENT: "urgent",
  DONE: "done",
});

export const SORT_OPTIONS = Object.freeze({
  TRIAGE: "triage",
  DUE_ASC: "due_asc",
  DUE_DESC: "due_desc",
  PRIORITY: "priority",
  TITLE: "title",
  CLIENT: "client",
  ID: "id",
});
