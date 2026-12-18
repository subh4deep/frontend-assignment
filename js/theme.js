// Theme management: light/dark CSS variable switching with localStorage persistence
// and system preference fallback when no user preference is saved.

export const THEME_STORAGE_KEY = "studio-work-tracker-theme";
export const THEMES = Object.freeze({
  LIGHT: "light",
  DARK: "dark",
});

/**
 * Safely reads a saved theme ("light" | "dark") from storage.
 */
export function getSavedTheme(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return null;
  try {
    const value = storage.getItem(THEME_STORAGE_KEY);
    return value === THEMES.LIGHT || value === THEMES.DARK ? value : null;
  } catch {
    return null;
  }
}

/**
 * Reads system color-scheme preference.
 */
export function getSystemTheme(matchMediaFn = typeof window !== "undefined" && window.matchMedia ? window.matchMedia.bind(window) : null) {
  if (!matchMediaFn) return THEMES.LIGHT;
  return matchMediaFn("(prefers-color-scheme: dark)").matches ? THEMES.DARK : THEMES.LIGHT;
}

/**
 * Resolves the active theme: saved preference first, otherwise system preference.
 */
export function resolveInitialTheme({ storage, matchMediaFn } = {}) {
  return getSavedTheme(storage) || getSystemTheme(matchMediaFn);
}

/**
 * Applies the active theme to the document root (`data-theme`).
 */
export function applyTheme(theme, rootElement = typeof document !== "undefined" ? document.documentElement : null) {
  const normalized = theme === THEMES.DARK ? THEMES.DARK : THEMES.LIGHT;
  if (rootElement) {
    rootElement.setAttribute("data-theme", normalized);
    rootElement.style.colorScheme = normalized;
  }
  return normalized;
}

/**
 * Saves theme preference to storage.
 */
export function saveTheme(theme, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/**
 * Initializes theme state, listens to OS theme changes when no preference is saved,
 * and returns `{ getTheme, toggleTheme }`.
 */
export function initTheme({
  onChange,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
  matchMediaFn = typeof window !== "undefined" && window.matchMedia ? window.matchMedia.bind(window) : null,
  rootElement = typeof document !== "undefined" ? document.documentElement : null,
} = {}) {
  let currentTheme = applyTheme(resolveInitialTheme({ storage, matchMediaFn }), rootElement);

  if (matchMediaFn) {
    const mediaQuery = matchMediaFn("(prefers-color-scheme: dark)");
    const handleSystemChange = (event) => {
      if (getSavedTheme(storage)) return;
      currentTheme = applyTheme(event.matches ? THEMES.DARK : THEMES.LIGHT, rootElement);
      if (onChange) onChange(currentTheme);
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleSystemChange);
    } else if (typeof mediaQuery.addListener === "function") {
      mediaQuery.addListener(handleSystemChange);
    }
  }

  return {
    getTheme() {
      return currentTheme;
    },
    setTheme(nextTheme) {
      currentTheme = applyTheme(nextTheme, rootElement);
      saveTheme(currentTheme, storage);
      if (onChange) onChange(currentTheme);
      return currentTheme;
    },
    toggleTheme() {
      const next = currentTheme === THEMES.DARK ? THEMES.LIGHT : THEMES.DARK;
      currentTheme = applyTheme(next, rootElement);
      saveTheme(currentTheme, storage);
      if (onChange) onChange(currentTheme);
      return currentTheme;
    },
  };
}
