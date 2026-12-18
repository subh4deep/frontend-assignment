// Pure UI rendering helpers built strictly on top of Stage 1 derived data and summaries.

import {
  DEMO_STATES,
  INDICATOR_LABELS,
  PRIORITY_LABELS,
  QUICK_FILTERS,
  STAGES,
  STATUS_LABELS,
  STATUS_LIST,
} from "./constants.js";
import { formatShortDate } from "./dates.js";
import { escapeHtml } from "./dom.js";

const STAGE_NAV_ITEMS = Object.freeze([
  { key: "all", label: "All work" },
  { key: STAGES.SHOOTS, label: "Shoots" },
  { key: STAGES.POST, label: "Post" },
  { key: STAGES.DELIVERIES, label: "Deliveries" },
]);

/**
 * Populates static/directory-backed dropdown options once data loads.
 */
export function populateFilterSelects({ clientSelect, ownerSelect, statusSelect, directory }) {
  const clientOptions = [
    `<option value="all">All clients</option>`,
    ...directory.clients.map(
      (client) => `<option value="${escapeHtml(client.name)}">${escapeHtml(client.name)}</option>`
    ),
  ];
  clientSelect.innerHTML = clientOptions.join("");

  const ownerOptions = [
    `<option value="all">All people</option>`,
    ...directory.people.map(
      (person) =>
        `<option value="${escapeHtml(person.initials)}">${escapeHtml(person.name)} (${escapeHtml(person.initials)})</option>`
    ),
  ];
  ownerSelect.innerHTML = ownerOptions.join("");

  const statusOptions = [
    `<option value="all">All statuses</option>`,
    ...STATUS_LIST.map(
      (status) =>
        `<option value="${escapeHtml(status)}">${escapeHtml(STATUS_LABELS[status] || status)}</option>`
    ),
  ];
  statusSelect.innerHTML = statusOptions.join("");
}

/**
 * Renders sidebar navigation links using directory clients and Stage 1 summary counts.
 */
export function renderSidebar({ stageLinksEl, clientLinksEl, totalSummary, stageCounts, filters }) {
  stageLinksEl.innerHTML = STAGE_NAV_ITEMS.map((stage) => {
    const isActive = filters.stage === stage.key && filters.client === "all";
    const count = stage.key === "all" ? totalSummary.total : (stageCounts[stage.key] ?? 0);
    return `
      <button
        type="button"
        class="nav-btn ${isActive ? "is-active" : ""}"
        data-nav-stage="${escapeHtml(stage.key)}"
        aria-current="${isActive ? "page" : "false"}"
      >
        <span>${escapeHtml(stage.label)}</span>
        <span class="nav-count">${count}</span>
      </button>
    `;
  }).join("");

  const clientBuckets = Object.values(totalSummary.byClient);
  clientLinksEl.innerHTML = clientBuckets
    .map((bucket) => {
      const isActive = filters.client === bucket.name;
      return `
        <button
          type="button"
          class="nav-btn ${isActive ? "is-active" : ""}"
          data-nav-client="${escapeHtml(bucket.name)}"
          aria-pressed="${isActive ? "true" : "false"}"
        >
          <span>${escapeHtml(bucket.name)}</span>
          <span class="nav-count">${bucket.open}/${bucket.total}</span>
        </button>
      `;
    })
    .join("");
}

/**
 * Updates header title, JSON reference date display, demo state buttons, and theme button state.
 */
export function renderHeader({
  pageEyebrowEl,
  pageTitleEl,
  subtitleEl,
  refDatePillEl,
  refDateValueEl,
  demoButtons,
  themeButtons,
  today,
  totalSummary,
  filters,
  demoState,
  theme,
}) {
  if (filters.client !== "all") {
    pageEyebrowEl.textContent = "Client";
    pageTitleEl.textContent = filters.client;
  } else if (filters.stage !== "all") {
    pageEyebrowEl.textContent = "Production stage";
    const activeStage = STAGE_NAV_ITEMS.find((item) => item.key === filters.stage);
    pageTitleEl.textContent = activeStage ? activeStage.label : "All work";
  } else {
    pageEyebrowEl.textContent = "Production";
    pageTitleEl.textContent = "All work";
  }

  const clientCount = Object.keys(totalSummary.byClient).length;
  if (demoState === DEMO_STATES.EMPTY) {
    subtitleEl.textContent = "0 items · Empty workspace state";
  } else {
    subtitleEl.textContent = `${totalSummary.total} items across ${clientCount} clients · ${totalSummary.open} open, ${totalSummary.done} done`;
  }

  if (today) {
    refDatePillEl.hidden = false;
    refDateValueEl.setAttribute("datetime", today);
    refDateValueEl.textContent = `${formatShortDate(today)} (${today})`;
  } else {
    refDatePillEl.hidden = true;
  }

  for (const button of demoButtons) {
    const active = button.dataset.demoState === demoState;
    button.setAttribute("aria-pressed", active ? "true" : "false");
  }

  const isDark = theme === "dark";
  for (const button of themeButtons) {
    button.setAttribute("aria-pressed", isDark ? "true" : "false");
    button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    const textEl = button.querySelector(".theme-text");
    if (textEl) {
      textEl.textContent = isDark ? "Light mode" : "Dark mode";
    } else {
      button.textContent = isDark ? "Light" : "Dark";
    }
  }
}

/**
 * Updates the 4 clickable summary tiles directly from Stage 1 summary counts.
 */
export function renderSummaryTiles({ summaryGridEl, tileDueTodayMetaEl, tileSummary, filters, today }) {
  const counts = {
    [QUICK_FILTERS.OVERDUE]: tileSummary.overdue,
    [QUICK_FILTERS.DUE_TODAY]: tileSummary.dueToday,
    [QUICK_FILTERS.BLOCKED]: tileSummary.blocked,
    [QUICK_FILTERS.WAITING_ON_CLIENT]: tileSummary.waitingOnClient,
  };

  if (tileDueTodayMetaEl && today) {
    tileDueTodayMetaEl.textContent = `Due ${formatShortDate(today)}`;
  }

  const tileButtons = summaryGridEl.querySelectorAll("[data-quick-filter]");
  for (const button of tileButtons) {
    const key = button.dataset.quickFilter;
    const isActive = filters.quickFilter === key;
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
    const countEl = button.querySelector(`[data-tile-count="${key}"]`);
    if (countEl) {
      countEl.textContent = String(counts[key] ?? 0);
    }
  }
}

/**
 * Syncs toolbar form controls with the current filter state.
 */
export function syncFilterControls({
  searchInput,
  clientSelect,
  ownerSelect,
  statusSelect,
  sortSelect,
  hideDoneCheckbox,
  clearBtn,
  resultsCountEl,
  filters,
  filteredCount,
  totalCount,
  activeFiltersPresent,
}) {
  if (searchInput.value !== filters.search) {
    searchInput.value = filters.search;
  }
  clientSelect.value = filters.client;
  ownerSelect.value = filters.owner;
  statusSelect.value = filters.status;
  sortSelect.value = filters.sortBy;
  hideDoneCheckbox.checked = filters.hideDone;
  clearBtn.hidden = !activeFiltersPresent;

  resultsCountEl.textContent =
    filteredCount === totalCount
      ? `Showing ${filteredCount} of ${totalCount} jobs`
      : `Showing ${filteredCount} of ${totalCount} jobs (filtered)`;
}

function renderIndicatorPills(item) {
  if (!item.indicators || item.indicators.length === 0) {
    return "";
  }
  return `
    <div class="row-indicators">
      ${item.indicators
        .map(
          (indicator) =>
            `<span class="indicator-pill indicator-${escapeHtml(indicator)}">${escapeHtml(
              INDICATOR_LABELS[indicator] || indicator
            )}</span>`
        )
        .join("")}
    </div>
  `;
}

function renderWorkRow(item) {
  const ownersTitle = item.ownerProfiles.map((p) => `${p.name} (${p.role})`).join(", ");
  const dueClasses = [
    "due-relative",
    item.isOverdue ? "is-overdue" : "",
    item.isDueToday ? "is-due-today" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <li class="work-row ${item.isDone ? "is-done" : ""}" data-item-id="${escapeHtml(item.id)}">
      <span class="row-id">${escapeHtml(item.id)}</span>
      <div class="row-main">
        <span class="row-title">${escapeHtml(item.title)}</span>
        ${renderIndicatorPills(item)}
      </div>
      <div class="row-context">
        <span>${escapeHtml(item.client)} · ${escapeHtml(item.brand)}</span>
        <span class="row-type">${escapeHtml(item.type)}</span>
      </div>
      <span class="status-badge status-${escapeHtml(item.status)}">${escapeHtml(
        STATUS_LABELS[item.status] || item.status
      )}</span>
      <span class="row-priority priority-${escapeHtml(item.priority)}">${escapeHtml(
        PRIORITY_LABELS[item.priority] || item.priority
      )}</span>
      <span class="row-owners" title="${escapeHtml(ownersTitle)}">${escapeHtml(
        item.owners.join(" · ")
      )}</span>
      <div class="row-due">
        <span class="${dueClasses}">${escapeHtml(item.dueRelative)}</span>
        <span class="due-short">${escapeHtml(item.dueShort)}</span>
      </div>
    </li>
  `;
}

/**
 * Renders the main content area (state banner, empty/filtered-empty state, or grouped work rows).
 */
export function renderWorkContent({
  stateBannerEl,
  loadingEl,
  errorEl,
  emptyEl,
  groupsEl,
  view,
  demoState,
  activeFiltersPresent,
}) {
  loadingEl.hidden = true;
  errorEl.hidden = true;

  if (demoState === DEMO_STATES.OVERLOAD) {
    stateBannerEl.hidden = false;
    stateBannerEl.textContent = `Overload demo active: ${view.totalSummary.total} jobs loaded (5× normal studio volume).`;
  } else {
    stateBannerEl.hidden = true;
    stateBannerEl.textContent = "";
  }

  if (view.totalSummary.total === 0) {
    groupsEl.innerHTML = "";
    emptyEl.hidden = false;
    emptyEl.innerHTML = `
      <p class="status-title">No work items in this workspace</p>
      <p class="status-copy">The workspace is currently in the empty demo state (0 jobs).</p>
      <button type="button" class="btn-primary" data-switch-normal>Load normal dataset (50)</button>
    `;
    return;
  }

  if (view.items.length === 0 && activeFiltersPresent) {
    groupsEl.innerHTML = "";
    emptyEl.hidden = false;
    emptyEl.innerHTML = `
      <p class="status-title">No jobs match the current filters</p>
      <p class="status-copy">Try clearing search terms or resetting active filters.</p>
      <button type="button" class="btn-primary" data-reset-filters>Clear filters</button>
    `;
    return;
  }

  emptyEl.hidden = true;
  emptyEl.innerHTML = "";

  const nonEmptyGroups = view.groups.filter((group) => group.count > 0);
  groupsEl.innerHTML = nonEmptyGroups
    .map(
      (group) => `
        <section class="triage-group" aria-labelledby="group-heading-${escapeHtml(group.key)}">
          <header class="triage-group-head">
            <h2 class="triage-group-title" id="group-heading-${escapeHtml(group.key)}">${escapeHtml(
              group.label
            )}</h2>
            <span class="triage-group-count">${group.count}</span>
          </header>
          <ul class="work-list">
            ${group.items.map(renderWorkRow).join("")}
          </ul>
        </section>
      `
    )
    .join("");
}
