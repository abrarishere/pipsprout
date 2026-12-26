import { showError } from "../core/ui.js";

export function initializeWindowControls() {
  const tauriWindowApi = window.__TAURI__ && window.__TAURI__.window;
  if (!tauriWindowApi || typeof tauriWindowApi.getCurrentWindow !== "function" || window.matchMedia("(max-width: 759px)").matches) return;

  const controls = document.getElementById("window-controls");
  const minimizeButton = document.getElementById("window-minimize");
  const maximizeButton = document.getElementById("window-maximize");
  const closeButton = document.getElementById("window-close");
  const appWindow = tauriWindowApi.getCurrentWindow();

  async function updateMaximizeButton() {
    const maximized = await appWindow.isMaximized();
    maximizeButton.textContent = maximized ? "❐" : "□";
    maximizeButton.setAttribute("aria-label", maximized ? "Restore window" : "Maximize window");
    maximizeButton.title = maximized ? "Restore" : "Maximize";
  }

  controls.hidden = false;
  minimizeButton.addEventListener("click", () => appWindow.minimize().catch(showError));
  maximizeButton.addEventListener("click", () => {
    appWindow.toggleMaximize().then(updateMaximizeButton).catch(showError);
  });
  closeButton.addEventListener("click", () => appWindow.close().catch(showError));
  updateMaximizeButton().catch(showError);
  appWindow
    .onResized(() => updateMaximizeButton().catch(showError))
    .then(unlisten => {
      window.addEventListener("beforeunload", unlisten, { once: true });
    })
    .catch(showError);
}
