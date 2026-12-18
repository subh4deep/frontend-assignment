// Stage 2 Dashboard Controller: wires Stage 1 data layer to responsive UI controls,
// theme persistence, URL demo-state sync, and accessible navigation.

import { DEMO_STATES, QUICK_FILTERS, STAGES } from "./js/constants.js";
import { loadStudioData, parseDemoState } from "./js/data.js";
import { computeSummary, deriveWorkItems } from "./js/derive.js";
import { hasActiveFilters } from "./js/dom.js";
import { createFilters, filterWorkItems, selectWorkView } from "./js/filters.js";
import {
  populateFilterSelects,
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
    searchInput: document.getElementById("filter-search"),
    clientSelect: document.getElementById("filter-client"),
    ownerSelect: document.getElementById("filter-owner"),
    statusSelect: document.getElementById("filter-status"),
    sortSelect: document.getElementById("filter-sort"),
    hideDoneCheckbox: document.getElementById("filter-hide-done"),
    clearFiltersBtn: document.getElementById("clear-filters"),
    resultsCount: document.getElementById("results-count"),
    stateBanner: document.getElementById("state-banner"),
    loadingState: document.getElementById("loading-state"),
    errorState: document.getElementById("error-state"),
    errorMessage: document.getElementById("error-message"),
    retryLoadBtn: document.getElementById("retry-load"),
    emptyState: document.getElementById("empty-state"),
    workGroups: document.getElementById("work-groups"),
  };

  const state = {
    demoState: parseDemoState(),
    today: "",
    directory: null,
    derivedItems: [],
    stageCounts: {},
    filters: createFilters(),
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

  function openSidebar() {
    els.sidebar.classList.add("is-open");
    els.sidebarBackdrop.hidden = false;
    els.navToggle.setAttribute("aria-expanded", "true");
    els.navClose.focus();
  }

  function closeSidebar({ returnFocus = false } = {}) {
    els.sidebar.classList.remove("is-open");
    els.sidebarBackdrop.hidden = true;
    els.navToggle.setAttribute("aria-expanded", "false");
    if (returnFocus) {
      els.navToggle.focus();
    }
  }

  function renderAll() {
    const view = selectWorkView(state.derivedItems, state.filters, state.directory);
    const scopedForTiles = filterWorkItems(state.derivedItems, {
      ...state.filters,
      quickFilter: QUICK_FILTERS.ALL,
    });
    const tileSummary = computeSummary(scopedForTiles, state.directory);
    const activeFiltersPresent = hasActiveFilters(state.filters);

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

    renderWorkContent({
      stateBannerEl: els.stateBanner,
      loadingEl: els.loadingState,
      errorEl: els.errorState,
      emptyEl: els.emptyState,
      groupsEl: els.workGroups,
      view,
      demoState: state.demoState,
      activeFiltersPresent,
    });
  }

  async function loadDataset(nextState, { syncUrl = false, replaceUrl = false } = {}) {
    state.demoState = parseDemoState(nextState);
    if (syncUrl) {
      updateUrlDemoState(state.demoState, { replace: replaceUrl });
    }

    state.isLoading = true;
    state.error = null;
    els.loadingState.hidden = false;
    els.errorState.hidden = true;
    els.emptyState.hidden = true;
    els.workGroups.innerHTML = "";
    els.subtitle.textContent = "Loading studio work…";

    try {
      const loaded = await loadStudioData({ state: state.demoState });
      state.today = loaded.today;
      state.directory = loaded.directory;
      state.derivedItems = deriveWorkItems(loaded.items, loaded.today, loaded.directory);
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

  // Mobile drawer events
  els.navToggle.addEventListener("click", openSidebar);
  els.navClose.addEventListener("click", () => closeSidebar({ returnFocus: true }));
  els.sidebarBackdrop.addEventListener("click", () => closeSidebar({ returnFocus: true }));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.sidebar.classList.contains("is-open")) {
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

  // Initial load: ensure URL ?state= is honored and preserved cleanly.
  loadDataset(state.demoState, { syncUrl: false });
}

initDashboard();
