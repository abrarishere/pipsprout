const STORAGE_KEY = "pipsprout-theme";
const THEME_COLORS = { light: "#fff9f0", dark: "#151a26" };

/** @returns {"light" | "dark"} */
function storedOrSystemTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* storage unavailable; fall back to system preference */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** @param {"light" | "dark"} theme */
function applyTheme(theme, button) {
  const root = document.documentElement;
  root.dataset.theme = theme === "dark" ? "dark" : "meadow";
  document.querySelector("meta[name=\"theme-color\"]")?.setAttribute("content", THEME_COLORS[theme]);
  if (button) {
    const dark = theme === "dark";
    const label = dark ? "Light mode" : "Dark mode";
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", `Switch to ${label.toLowerCase()}`);
    button.title = label;
    button.querySelector("[aria-hidden]").textContent = dark ? "☀" : "☾";
    button.querySelector(".topbar-button-label").textContent = label;
  }
  window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

export function initializeTheme() {
  const button = document.getElementById("theme-button");
  let theme = storedOrSystemTheme();
  applyTheme(theme, button);

  button?.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
    applyTheme(theme, button);
  });
}
