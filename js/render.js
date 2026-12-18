// Pure UI rendering helpers built strictly on top of Stage 1 derived data,
// Stage 1 summaries, and Stage 3 display grouping.

import {
  DEMO_STATES,
  INDICATORS,
  INDICATOR_LABELS,
  PRIORITY_LABELS,
  QUICK_FILTERS,
  STAGES,
  STAGE_LABELS,
  STATUS_LABELS,
  STATUS_LIST,
} from "./constants.js";
import { formatShortDate } from "./dates.js";
import { escapeHtml } from "./dom.js";
import { groupForDisplay } from "./groups.js";

const STAGE_NAV_ITEMS = Object.freeze([
  { key: "all", label: "All work" },
  { key: STAGES.SHOOTS, label: "Shoots" },
  { key: STAGES.POST, label: "Post" },
  { key: STAGES.DELIVERIES, label: "Deliveries" },
]);

const INDICATOR_ICONS = Object.freeze({
  [INDICATORS.OVERDUE]: "▲",
  [INDICATORS.BLOCKED]: "■",
  [INDICATORS.DUE_TODAY]: "◷",
  [INDICATORS.WAITING_ON_CLIENT]: "◎",
  [INDICATORS.URGENT]: "⚡",
});

const PRIORITY_PREFIX = Object.freeze({
  urgent: "!! ",
  high: "↑ ",
  normal: "",
  low: "↓ ",
});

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
        `<option value="${escapeHtml(person.initials)}">${escapeHtml(person.name)} (${escapeHtml(
          person.initials
        )})</option>`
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
    const count = stage.key === "all" ? totalSummary.total : stageCounts[stage.key] ?? 0;
    return `
      <button
        type="button"
        class="nav-btn ${isActive ? "is-active" : ""}"
        data-nav-stage="${escapeHtml(stage.key)}"
        ${isActive ? 'aria-current="page"' : ""}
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
  if (filters.client !== "all" && filters.stage !== "all") {
    const stageLabel = STAGE_LABELS[filters.stage] || filters.stage;
    pageEyebrowEl.textContent = `${filters.client} · ${stageLabel}`;
    pageTitleEl.textContent = filters.client;
  } else if (filters.client !== "all") {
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
        .map((indicator) => {
          const icon = INDICATOR_ICONS[indicator] || "•";
          const label = INDICATOR_LABELS[indicator] || indicator;
          return `<span class="indicator-pill indicator-${escapeHtml(
            indicator
          )}"><span aria-hidden="true">${icon}</span> ${escapeHtml(label)}</span>`;
        })
        .join("")}
    </div>
  `;
}

function renderOwnersCell(item) {
  const profiles = item.ownerProfiles || [];
  if (profiles.length === 0) {
    return `<span class="row-owners">Unassigned</span>`;
  }
  const names = profiles.map((p) => p.name).join(" · ");
  const rolesHint = profiles.map((p) => `${p.name} — ${p.role}`).join(", ");
  return `
    <div class="row-owners" title="${escapeHtml(rolesHint)}">
      <span class="owner-names">${escapeHtml(names)}</span>
      <span class="owner-initials-row">
        ${profiles
          .map(
            (p) =>
              `<span class="owner-chip" aria-hidden="true">${escapeHtml(p.initials)}</span>`
          )
          .join("")}
      </span>
    </div>
  `;
}

function renderWorkRow(item, selectedItemId) {
  const rowModifiers = [
    "work-row",
    item.isDone ? "is-done" : "",
    item.isOverdue ? "is-overdue" : "",
    item.isBlocked ? "is-blocked" : "",
    item.isDueToday ? "is-due-today" : "",
    item.isWaitingOnClient ? "is-waiting" : "",
    item.isUrgent ? "is-urgent" : "",
    selectedItemId === item.id ? "is-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const dueClasses = [
    "due-relative",
    item.isOverdue ? "is-overdue" : "",
    item.isDueToday ? "is-due-today" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const priorityLabel = `${PRIORITY_PREFIX[item.priority] || ""}${
    PRIORITY_LABELS[item.priority] || item.priority
  }`;

  const ownerNamesText = (item.ownerProfiles || []).map((p) => p.name).join(", ");
  const ariaLabel = `${item.id}: ${item.title}. Status: ${
    STATUS_LABELS[item.status] || item.status
  }. Due: ${item.dueRelative}. Owners: ${ownerNamesText}. Open details.`;

  return `
    <li class="${rowModifiers}" data-item-id="${escapeHtml(item.id)}">
      <button
        type="button"
        class="work-row-trigger"
        data-open-item="${escapeHtml(item.id)}"
        aria-label="${escapeHtml(ariaLabel)}"
        aria-haspopup="dialog"
      >
        <span class="row-id">${escapeHtml(item.id)}</span>
        <div class="row-main">
          <span class="row-title">${escapeHtml(item.title)}</span>
          ${renderIndicatorPills(item)}
        </div>
        <div class="row-context">
          <span class="row-client-brand">${escapeHtml(item.client)} · ${escapeHtml(
            item.brand
          )}</span>
          <span class="row-type">${escapeHtml(item.type)}</span>
        </div>
        <span class="status-badge status-${escapeHtml(item.status)}">${escapeHtml(
          STATUS_LABELS[item.status] || item.status
        )}</span>
        <span class="row-priority priority-${escapeHtml(item.priority)}">${escapeHtml(
          priorityLabel
        )}</span>
        ${renderOwnersCell(item)}
        <div class="row-due">
          <span class="${dueClasses}">${escapeHtml(item.dueRelative)}</span>
          <span class="due-short">${escapeHtml(item.dueShort)}</span>
        </div>
      </button>
    </li>
  `;
}

/**
 * Renders the main content area (state banner, empty/filtered-empty state, or collapsible groups).
 */
export function renderWorkContent({
  stateBannerEl,
  groupControlsEl,
  loadingEl,
  errorEl,
  emptyEl,
  groupsEl,
  view,
  demoState,
  activeFiltersPresent,
  collapsedGroups = new Set(),
  selectedItemId = null,
}) {
  loadingEl.hidden = true;
  errorEl.hidden = true;

  if (demoState === DEMO_STATES.OVERLOAD) {
    stateBannerEl.hidden = false;
    stateBannerEl.textContent = `Overload demo active: ${view.totalSummary.total} jobs loaded (5× normal studio volume). Collapse sections below to scan quickly.`;
  } else {
    stateBannerEl.hidden = true;
    stateBannerEl.textContent = "";
  }

  if (view.totalSummary.total === 0) {
    if (groupControlsEl) groupControlsEl.hidden = true;
    groupsEl.innerHTML = "";
    emptyEl.hidden = false;
    emptyEl.innerHTML = `
      <p class="status-title">No work items in this workspace</p>
      <p class="status-copy">The workspace is currently in the empty demo state (0 jobs).</p>
      <button type="button" class="btn-primary" data-switch-normal>Load normal dataset (50)</button>
    `;
    return [];
  }

  if (view.items.length === 0 && activeFiltersPresent) {
    if (groupControlsEl) groupControlsEl.hidden = true;
    groupsEl.innerHTML = "";
    emptyEl.hidden = false;
    emptyEl.innerHTML = `
      <p class="status-title">No jobs match the current filters</p>
      <p class="status-copy">Try clearing search terms or resetting active filters.</p>
      <button type="button" class="btn-primary" data-reset-filters>Clear filters</button>
    `;
    return [];
  }

  emptyEl.hidden = true;
  emptyEl.innerHTML = "";
  if (groupControlsEl) groupControlsEl.hidden = false;

  const displayGroups = groupForDisplay(view.items).filter((group) => group.count > 0);
  groupsEl.innerHTML = displayGroups
    .map((group) => {
      const isCollapsed = collapsedGroups.has(group.key);
      const panelId = `group-panel-${group.key}`;
      const toggleLabel = `${isCollapsed ? "Expand" : "Collapse"} ${group.label} (${group.count} ${
        group.count === 1 ? "job" : "jobs"
      })`;
      return `
        <section
          class="triage-group group-tone-${escapeHtml(group.tone)}"
          aria-labelledby="group-heading-${escapeHtml(group.key)}"
          data-group-key="${escapeHtml(group.key)}"
        >
          <div class="triage-group-head">
            <span class="group-chevron" aria-hidden="true">${isCollapsed ? "▸" : "▾"}</span>
            <div class="group-title-wrap">
              <h2 class="triage-group-title" id="group-heading-${escapeHtml(group.key)}">${escapeHtml(
                group.label
              )}</h2>
              <span class="triage-group-desc">${escapeHtml(group.description)}</span>
            </div>
            <span class="triage-group-count">${group.count}</span>
            <button
              type="button"
              class="triage-group-toggle"
              data-group-toggle="${escapeHtml(group.key)}"
              aria-expanded="${isCollapsed ? "false" : "true"}"
              aria-controls="${escapeHtml(panelId)}"
              aria-label="${escapeHtml(toggleLabel)}"
            ></button>
          </div>
          <div id="${escapeHtml(panelId)}" class="triage-group-panel" ${isCollapsed ? "hidden" : ""}>
            <ul class="work-list">
              ${group.items.map((item) => renderWorkRow(item, selectedItemId)).join("")}
            </ul>
          </div>
        </section>
      `;
    })
    .join("");

  return displayGroups;
}

/**
 * Renders full job details inside the accessible slide-over drawer using only real JSON + derived data.
 */
export function renderDetailDrawer({
  drawerIdEl,
  drawerStageEl,
  drawerBodyEl,
  item,
  today,
  directory,
}) {
  if (!item) {
    drawerIdEl.textContent = "";
    drawerStageEl.textContent = "";
    drawerBodyEl.innerHTML = "";
    return;
  }

  drawerIdEl.textContent = item.id;
  drawerStageEl.textContent = STAGE_LABELS[item.stage] || item.stage;

  const clientBrands = directory ? directory.getBrands(item.client) : [item.brand];
  const ownersHtml = (item.ownerProfiles || [])
    .map(
      (person) => `
        <li class="drawer-owner-item">
          <div class="drawer-owner-info">
            <span class="owner-chip">${escapeHtml(person.initials)}</span>
            <div>
              <div class="drawer-owner-name">${escapeHtml(person.name)}</div>
              <div class="drawer-owner-role">${escapeHtml(person.role)}</div>
            </div>
          </div>
          <button
            type="button"
            class="btn-ghost btn-xs"
            data-drawer-filter-owner="${escapeHtml(person.initials)}"
          >
            Filter jobs
          </button>
        </li>
      `
    )
    .join("");

  const indicatorsHtml =
    item.indicators && item.indicators.length > 0
      ? `<div class="drawer-indicators">${renderIndicatorPills(item)}</div>`
      : `<p class="drawer-muted-note">No active risk or wait flags.</p>`;

  drawerBodyEl.innerHTML = `
    <h2 id="drawer-title" class="drawer-title">${escapeHtml(item.title)}</h2>

    ${indicatorsHtml}

    <dl class="drawer-meta-grid">
      <div class="drawer-meta-card">
        <dt>Status</dt>
        <dd>
          <span class="status-badge status-${escapeHtml(item.status)}">${escapeHtml(
            STATUS_LABELS[item.status] || item.status
          )}</span>
        </dd>
      </div>

      <div class="drawer-meta-card">
        <dt>Priority</dt>
        <dd>
          <span class="row-priority priority-${escapeHtml(item.priority)}">${escapeHtml(
            (PRIORITY_PREFIX[item.priority] || "") + (PRIORITY_LABELS[item.priority] || item.priority)
          )}</span>
        </dd>
      </div>

      <div class="drawer-meta-card">
        <dt>Due date</dt>
        <dd>
          <span class="drawer-due-rel ${item.isOverdue ? "is-overdue" : item.isDueToday ? "is-due-today" : ""}">${escapeHtml(
            item.dueRelative
          )}</span>
          <span class="drawer-due-iso">${escapeHtml(item.dueShort)} (${escapeHtml(item.due)})</span>
        </dd>
      </div>

      <div class="drawer-meta-card">
        <dt>Reference date</dt>
        <dd class="drawer-mono">${escapeHtml(today)}</dd>
      </div>
    </dl>

    <section class="drawer-section" aria-label="Client and deliverable">
      <div class="drawer-section-head">
        <h3>Client &amp; Deliverable</h3>
        <button
          type="button"
          class="btn-ghost btn-xs"
          data-drawer-filter-client="${escapeHtml(item.client)}"
        >
          Filter ${escapeHtml(item.client)}
        </button>
      </div>
      <dl class="drawer-detail-list">
        <div>
          <dt>Client</dt>
          <dd>${escapeHtml(item.client)}</dd>
        </div>
        <div>
          <dt>Brand</dt>
          <dd>${escapeHtml(item.brand)}</dd>
        </div>
        <div>
          <dt>Work type</dt>
          <dd>${escapeHtml(item.type)}</dd>
        </div>
        <div>
          <dt>Client brands</dt>
          <dd>${escapeHtml(clientBrands.join(", "))}</dd>
        </div>
      </dl>
    </section>

    <section class="drawer-section" aria-label="Assigned team">
      <h3>Assigned Team (${item.ownerProfiles.length})</h3>
      <ul class="drawer-owners-list">
        ${ownersHtml}
      </ul>
    </section>
  `;
}
