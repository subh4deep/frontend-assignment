// Pure calendar date helpers driven strictly by the JSON reference date (`today`).
// Never reads the system clock (Date.now / new Date()).

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
const MONTHS = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

/**
 * Parses a strict YYYY-MM-DD string into calendar components and UTC epoch ms.
 */
export function parseIsoDate(iso) {
  if (typeof iso !== "string") {
    throw new TypeError(`Expected ISO date string YYYY-MM-DD, received ${typeof iso}`);
  }
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) {
    throw new RangeError(`Invalid ISO date format: "${iso}"`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new RangeError(`Non-existent calendar date: "${iso}"`);
  }

  return { year, month, day, utcMs };
}

/**
 * Returns the signed whole-day difference (targetIso - referenceIso).
 * Negative values mean targetIso is earlier than referenceIso (past due).
 * Zero means targetIso equals referenceIso (due today).
 */
export function diffDays(targetIso, referenceIso) {
  const target = parseIsoDate(targetIso);
  const reference = parseIsoDate(referenceIso);
  return Math.round((target.utcMs - reference.utcMs) / MS_PER_DAY);
}

/**
 * Shifts a YYYY-MM-DD calendar date by `deltaDays` without timezone drift.
 */
export function addDays(iso, deltaDays) {
  const { utcMs } = parseIsoDate(iso);
  const shifted = new Date(utcMs + deltaDays * MS_PER_DAY);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats YYYY-MM-DD as "Nov 20".
 */
export function formatShortDate(iso) {
  const { month, day } = parseIsoDate(iso);
  return `${MONTHS[month - 1]} ${day}`;
}

/**
 * Computes due-date metadata relative to the JSON `today` reference date.
 */
export function getDueMeta(dueIso, todayIso, { isDone = false } = {}) {
  const daysDelta = diffDays(dueIso, todayIso);
  const shortDate = formatShortDate(dueIso);

  if (isDone) {
    return {
      daysDelta,
      shortDate,
      relativeLabel: `Done · ${shortDate}`,
      isOverdue: false,
      isDueToday: false,
      isDueSoon: false,
    };
  }

  const isOverdue = daysDelta < 0;
  const isDueToday = daysDelta === 0;
  const isDueSoon = daysDelta > 0 && daysDelta <= 3;

  let relativeLabel;
  if (daysDelta < 0) {
    relativeLabel = `${Math.abs(daysDelta)}d overdue`;
  } else if (daysDelta === 0) {
    relativeLabel = "Due today";
  } else if (daysDelta === 1) {
    relativeLabel = "Due tomorrow";
  } else {
    relativeLabel = `In ${daysDelta}d`;
  }

  return {
    daysDelta,
    shortDate,
    relativeLabel,
    isOverdue,
    isDueToday,
    isDueSoon,
  };
}
