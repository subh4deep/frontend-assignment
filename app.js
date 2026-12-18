// Dashboard Controller: wires Stage 1 data layer & Stage 2 controls to Stage 3
// collapsible groups, polished work cards, and accessible detail drawer.

import { DEMO_STATES, QUICK_FILTERS, STAGES, STATUSES } from "./js/constants.js";
import { loadStudioData, parseDemoState } from "./js/data.js";
import { computeSummary, deriveWorkItems } from "./js/derive.js";
import { hasActiveFilters } from "./js/dom.js";
import { createFilters, filterWorkItems, selectWorkView } from "./js/filters.js";
import { DISPLAY_GROUPS } from "./js/groups.js";
import {
  populateFilterSelects,
  renderDetailDrawer,
  renderHeader,
  renderSidebar,
  renderSummaryTiles,
  renderWorkContent,
  syncFilterControls,
} from "./js/render.js";
import { initTheme } from "./js/theme.js";

function computeStageCounts(derivedItems) {
  return {
    [STAGES.SHOOTS]: filterWorkItems(derivedItems, { stage: STAGES.SHOOTS }).length,
    [STAGES.POST]: filterWorkItems(derivedItems, { stage: STAGES.POST }).length,
    [STAGES.DELIVERIES]: filterWorkItems(derivedItems, { stage: STAGES.DELIVERIES }).length,
  };
}

function defaultCollapsedForState(demoState) {
  if (demoState === DEMO_STATES.OVERLOAD) {
    return new Set([DISPLAY_GROUPS.UPCOMING, DISPLAY_GROUPS.LATER, DISPLAY_GROUPS.DONE]);
  }
  return new Set([DISPLAY_GROUPS.DONE]);
}

function updateUrlDemoState(state, { replace = false } = {}) {
  if (typeof window === "undefined" || !window.history) return;
  const url = new URL(window.location.href);
  url.searchParams.set("state", state);
  if (replace) {
    window.history.replaceState({ state }, "", url);
  } else {
    window.history.pushState({ state }, "", url);
  }
}

function initDashboard() {
  const els = {
    mobileTopbar: document.getElementById("mobile-topbar"),
    mainContent: document.getElementById("main-content"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    navToggle: document.getElementById("nav-toggle"),
    navClose: document.getElementById("nav-close"),
    stageLinks: document.getElementById("stage-links"),
    clientLinks: document.getElementById("client-links"),
    pageEyebrow: document.getElementById("page-eyebrow"),
    pageTitle: document.getElementById("page-title"),
    subtitle: document.getElementById("subtitle"),
    refDatePill: document.getElementById("ref-date-pill"),
    refDateValue: document.getElementById("ref-date-value"),
    demoButtons: [...document.querySelectorAll("[data-demo-state]")],
    themeButtons: [...document.querySelectorAll("[data-theme-toggle]")],
    summaryTiles: document.getElementById("summary-tiles"),
    tileDueTodayMeta: document.getElementById("tile-due-today-meta"),
    toolbar: document.getElementById("toolbar"),
    searchInput: document.getElementById("filter-search"),
    clientSelect: document.getElementById("filter-client"),
    ownerSelect: document.getElementById("filter-owner"),
    statusSelect: document.getElementById("filter-status"),
    sortSelect: document.getElementById("filter-sort"),
    hideDoneCheckbox: document.getElementById("filter-hide-done"),
    clearFiltersBtn: document.getElementById("clear-filters"),
    resultsCount: document.getElementById("results-count"),
    stateBanner: document.getElementById("state-banner"),
    groupControls: document.getElementById("group-controls"),
    expandAllBtn: document.getElementById("expand-all-groups"),
    collapseAllBtn: document.getElementById("collapse-all-groups"),
    loadingState: document.getElementById("loading-state"),
    errorState: document.getElementById("error-state"),
    errorMessage: document.getElementById("error-message"),
    retryLoadBtn: document.getElementById("retry-load"),
    emptyState: document.getElementById("empty-state"),
    workGroups: document.getElementById("work-groups"),
    drawerBackdrop: document.getElementById("drawer-backdrop"),
    detailDrawer: document.getElementById("detail-drawer"),
    drawerId: document.getElementById("drawer-id"),
    drawerStage: document.getElementById("drawer-stage"),
    drawerBody: document.getElementById("drawer-body"),
    drawerClose: document.getElementById("drawer-close"),
  };

  const state = {
    demoState: parseDemoState(),
    today: "",
    directory: null,
    derivedItems: [],
    itemsById: new Map(),
    stageCounts: {},
    filters: createFilters(),
    collapsedGroups: defaultCollapsedForState(parseDemoState()),
    renderedGroupKeys: [],
    selectedItemId: null,
    lastDrawerTrigger: null,
    isLoading: true,
    error: null,
  };

  const themeController = initTheme({
    onChange: () => {
      if (!state.isLoading && !state.error) {
        renderAll();
      }
    },
  });

  const mobileMediaQuery =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 860px)")
      : { matches: false, addEventListener: null, removeEventListener: null };

  function syncModalInertState() {
    const drawerOpen = !els.detailDrawer.hidden;
    const mobileMode = Boolean(mobileMediaQuery.matches);
    const sidebarOpen = mobileMode && els.sidebar.classList.contains("is-open");

    els.mobileTopbar.inert = drawerOpen || sidebarOpen;
    els.mainContent.inert = drawerOpen || sidebarOpen;
    els.sidebar.inert = drawerOpen || (mobileMode && !sidebarOpen);
  }

  function openSidebar() {
    if (!els.detailDrawer.hidden) {
      closeDrawer({ returnFocus: false });
    }
    els.sidebar.classList.add("is-open");
    els.sidebarBackdrop.hidden = false;
    els.navToggle.setAttribute("aria-expanded", "true");
    syncModalInertState();
    els.navClose.focus();
  }

  function closeSidebar({ returnFocus = false } = {}) {
    els.sidebar.classList.remove("is-open");
    els.sidebarBackdrop.hidden = true;
    els.navToggle.setAttribute("aria-expanded", "false");
    syncModalInertState();
    if (returnFocus) {
      els.navToggle.focus();
    }
  }

  function openDrawer(itemId, triggerEl = null) {
    const item = state.itemsById.get(itemId);
    if (!item) return;

    if (els.sidebar.classList.contains("is-open")) {
      closeSidebar({ returnFocus: false });
    }

    state.selectedItemId = itemId;
    state.lastDrawerTrigger = triggerEl || document.activeElement;

    renderDetailDrawer({
      drawerIdEl: els.drawerId,
      drawerStageEl: els.drawerStage,
      drawerBodyEl: els.drawerBody,
      item,
      today: state.today,
      directory: state.directory,
    });

    els.drawerBackdrop.hidden = false;
    els.detailDrawer.hidden = false;
    document.body.classList.add("drawer-open");
    renderAll();
    syncModalInertState();
    els.drawerClose.focus();
  }

  function closeDrawer({ returnFocus = true } = {}) {
    if (els.detailDrawer.hidden) return;
    const prevTrigger = state.lastDrawerTrigger;
    const prevId = state.selectedItemId;

    state.selectedItemId = null;
    state.lastDrawerTrigger = null;
    els.detailDrawer.hidden = true;
    els.drawerBackdrop.hidden = true;
    document.body.classList.remove("drawer-open");
    renderAll();
    syncModalInertState();

    if (returnFocus) {
      const target =
        (prevId && els.workGroups.querySelector(`[data-open-item="${CSS.escape(prevId)}"]`)) ||
        prevTrigger;
      if (target && typeof target.focus === "function") {
        target.focus();
      }
    }
  }

  function renderAll() {
    els.summaryTiles.hidden = false;
    els.toolbar.hidden = false;

    const view = selectWorkView(state.derivedItems, state.filters, state.directory);
    const scopedForTiles = filterWorkItems(state.derivedItems, {
      ...state.filters,
      quickFilter: QUICK_FILTERS.ALL,
    });
    const tileSummary = computeSummary(scopedForTiles, state.directory);
    const activeFiltersPresent = hasActiveFilters(state.filters);

    // Auto-expand Completed if user explicitly asks for done items.
    if (
      state.filters.status === STATUSES.DONE ||
      state.filters.quickFilter === QUICK_FILTERS.DONE
    ) {
      state.collapsedGroups.delete(DISPLAY_GROUPS.DONE);
    }

    renderHeader({
      pageEyebrowEl: els.pageEyebrow,
      pageTitleEl: els.pageTitle,
      subtitleEl: els.subtitle,
      refDatePillEl: els.refDatePill,
      refDateValueEl: els.refDateValue,
      demoButtons: els.demoButtons,
      themeButtons: els.themeButtons,
      today: state.today,
      totalSummary: view.totalSummary,
      filters: state.filters,
      demoState: state.demoState,
      theme: themeController.getTheme(),
    });

    renderSidebar({
      stageLinksEl: els.stageLinks,
      clientLinksEl: els.clientLinks,
      totalSummary: view.totalSummary,
      stageCounts: state.stageCounts,
      filters: state.filters,
    });

    renderSummaryTiles({
      summaryGridEl: els.summaryTiles,
      tileDueTodayMetaEl: els.tileDueTodayMeta,
      tileSummary,
      filters: state.filters,
      today: state.today,
    });

    syncFilterControls({
      searchInput: els.searchInput,
      clientSelect: els.clientSelect,
      ownerSelect: els.ownerSelect,
      statusSelect: els.statusSelect,
      sortSelect: els.sortSelect,
      hideDoneCheckbox: els.hideDoneCheckbox,
      clearBtn: els.clearFiltersBtn,
      resultsCountEl: els.resultsCount,
      filters: state.filters,
      filteredCount: view.items.length,
      totalCount: view.totalSummary.total,
      activeFiltersPresent,
    });

    const renderedGroups = renderWorkContent({
      stateBannerEl: els.stateBanner,
      groupControlsEl: els.groupControls,
      loadingEl: els.loadingState,
      errorEl: els.errorState,
      emptyEl: els.emptyState,
      groupsEl: els.workGroups,
      view,
      demoState: state.demoState,
      activeFiltersPresent,
      collapsedGroups: state.collapsedGroups,
      selectedItemId: state.selectedItemId,
    });

    state.renderedGroupKeys = renderedGroups.map((g) => g.key);
  }

  async function loadDataset(nextState, { syncUrl = false, replaceUrl = false } = {}) {
    state.demoState = parseDemoState(nextState);
    if (syncUrl) {
      updateUrlDemoState(state.demoState, { replace: replaceUrl });
    }

    if (!els.detailDrawer.hidden) {
      closeDrawer({ returnFocus: false });
    }

    state.isLoading = true;
    state.error = null;
    state.collapsedGroups = defaultCollapsedForState(state.demoState);
    els.loadingState.hidden = false;
    els.errorState.hidden = true;
    els.emptyState.hidden = true;
    els.summaryTiles.hidden = true;
    els.toolbar.hidden = true;
    els.stateBanner.hidden = true;
    els.refDatePill.hidden = true;
    els.groupControls.hidden = true;
    els.workGroups.innerHTML = "";
    els.subtitle.textContent = "Loading studio work…";

    try {
      const loaded = await loadStudioData({ state: state.demoState });
      state.today = loaded.today;
      state.directory = loaded.directory;
      state.derivedItems = deriveWorkItems(loaded.items, loaded.today, loaded.directory);
      state.itemsById = new Map(state.derivedItems.map((item) => [item.id, item]));
      state.stageCounts = computeStageCounts(state.derivedItems);
      state.isLoading = false;

      populateFilterSelects({
        clientSelect: els.clientSelect,
        ownerSelect: els.ownerSelect,
        statusSelect: els.statusSelect,
        directory: state.directory,
      });

      renderAll();
    } catch (err) {
      state.isLoading = false;
      state.error = err;
      state.today = "";
      state.directory = null;
      state.derivedItems = [];
      state.itemsById = new Map();
      state.stageCounts = {};
      state.renderedGroupKeys = [];
      els.stageLinks.innerHTML = "";
      els.clientLinks.innerHTML = "";
      els.summaryTiles.hidden = true;
      els.toolbar.hidden = true;
      els.refDatePill.hidden = true;
      els.loadingState.hidden = true;
      els.errorState.hidden = false;
      els.errorMessage.textContent = err?.message || "Failed to load JSON data files.";
      els.subtitle.textContent = "Error loading studio data";
    }
  }

  function resetFilters() {
    state.filters = createFilters();
    renderAll();
  }

  // Mobile drawer events & viewport resize cleanup
  els.navToggle.addEventListener("click", openSidebar);
  els.navClose.addEventListener("click", () => closeSidebar({ returnFocus: true }));
  els.sidebarBackdrop.addEventListener("click", () => closeSidebar({ returnFocus: true }));

  function handleViewportChange(event) {
    if (!event.matches) {
      closeSidebar({ returnFocus: false });
    } else {
      syncModalInertState();
    }
  }

  if (typeof mobileMediaQuery.addEventListener === "function") {
    mobileMediaQuery.addEventListener("change", handleViewportChange);
    window.addEventListener(
      "pagehide",
      () => {
        mobileMediaQuery.removeEventListener("change", handleViewportChange);
      },
      { once: true }
    );
  }
  syncModalInertState();

  // Detail drawer events
  els.drawerClose.addEventListener("click", () => closeDrawer({ returnFocus: true }));
  els.drawerBackdrop.addEventListener("click", () => closeDrawer({ returnFocus: true }));
  els.drawerBody.addEventListener("click", (event) => {
    const clientBtn = event.target.closest("[data-drawer-filter-client]");
    if (clientBtn) {
      state.filters.client = clientBtn.dataset.drawerFilterClient;
      closeDrawer({ returnFocus: false });
      return;
    }
    const ownerBtn = event.target.closest("[data-drawer-filter-owner]");
    if (ownerBtn) {
      state.filters.owner = ownerBtn.dataset.drawerFilterOwner;
      closeDrawer({ returnFocus: false });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!els.detailDrawer.hidden) {
      closeDrawer({ returnFocus: true });
    } else if (els.sidebar.classList.contains("is-open")) {
      closeSidebar({ returnFocus: true });
    }
  });

  // Theme toggle
  for (const btn of els.themeButtons) {
    btn.addEventListener("click", () => {
      themeController.toggleTheme();
    });
  }

  // Demo state switcher
  for (const btn of els.demoButtons) {
    btn.addEventListener("click", () => {
      const nextState = btn.dataset.demoState;
      if (nextState && nextState !== state.demoState) {
        loadDataset(nextState, { syncUrl: true });
      }
    });
  }

  window.addEventListener("popstate", () => {
    const urlState = parseDemoState(window.location.search);
    if (urlState !== state.demoState) {
      loadDataset(urlState, { syncUrl: false });
    }
  });

  // Summary tile quick filters
  els.summaryTiles.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-quick-filter]");
    if (!tile || state.isLoading || state.error) return;
    const key = tile.dataset.quickFilter;
    state.filters.quickFilter = state.filters.quickFilter === key ? QUICK_FILTERS.ALL : key;
    renderAll();
  });

  // Sidebar navigation (stages & clients)
  els.stageLinks.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-nav-stage]");
    if (!btn || state.isLoading || state.error) return;
    state.filters.stage = btn.dataset.navStage || "all";
    state.filters.client = "all";
    renderAll();
    if (els.sidebar.classList.contains("is-open")) {
      closeSidebar();
    }
  });

  els.clientLinks.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-nav-client]");
    if (!btn || state.isLoading || state.error) return;
    const selectedClient = btn.dataset.navClient;
    state.filters.client = state.filters.client === selectedClient ? "all" : selectedClient;
    renderAll();
    if (els.sidebar.classList.contains("is-open")) {
      closeSidebar();
    }
  });

  // Group expand/collapse & row details
  els.expandAllBtn.addEventListener("click", () => {
    state.collapsedGroups.clear();
    renderAll();
  });

  els.collapseAllBtn.addEventListener("click", () => {
    state.collapsedGroups = new Set(state.renderedGroupKeys);
    renderAll();
  });

  els.workGroups.addEventListener("click", (event) => {
    const toggleBtn = event.target.closest("[data-group-toggle]");
    if (toggleBtn) {
      const key = toggleBtn.dataset.groupToggle;
      if (state.collapsedGroups.has(key)) {
        state.collapsedGroups.delete(key);
      } else {
        state.collapsedGroups.add(key);
      }
      renderAll();
      return;
    }

    const itemTrigger = event.target.closest("[data-open-item]");
    if (itemTrigger) {
      openDrawer(itemTrigger.dataset.openItem, itemTrigger);
    }
  });

  // Toolbar controls
  els.searchInput.addEventListener("input", () => {
    state.filters.search = els.searchInput.value;
    renderAll();
  });

  els.clientSelect.addEventListener("change", () => {
    state.filters.client = els.clientSelect.value;
    renderAll();
  });

  els.ownerSelect.addEventListener("change", () => {
    state.filters.owner = els.ownerSelect.value;
    renderAll();
  });

  els.statusSelect.addEventListener("change", () => {
    state.filters.status = els.statusSelect.value;
    renderAll();
  });

  els.sortSelect.addEventListener("change", () => {
    state.filters.sortBy = els.sortSelect.value;
    renderAll();
  });

  els.hideDoneCheckbox.addEventListener("change", () => {
    state.filters.hideDone = els.hideDoneCheckbox.checked;
    renderAll();
  });

  els.clearFiltersBtn.addEventListener("click", resetFilters);
  els.retryLoadBtn.addEventListener("click", () => loadDataset(state.demoState));

  els.emptyState.addEventListener("click", (event) => {
    if (event.target.closest("[data-reset-filters]")) {
      resetFilters();
    } else if (event.target.closest("[data-switch-normal]")) {
      loadDataset(DEMO_STATES.NORMAL, { syncUrl: true });
    }
  });

  loadDataset(state.demoState, { syncUrl: false });
}

initDashboard();
