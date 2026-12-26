import { state } from "../core/state.js";
import { elements, setBusy } from "../core/ui.js";

const settingsKey = activity => `pipsprout-settings-${activity}`;

function readSettings(activity) {
  const [minValue, maxValue] = activity === "letters" ? [65, 90] : activity === "urdu" ? [0, 38] : [0, 20];
  const defaults = { minValue, maxValue, intervalSeconds: 1, mode: "random" };
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey(activity))) || {};
    const interval = Number(saved.intervalSeconds);
    return {
      ...defaults,
      ...saved,
      intervalSeconds: Number.isFinite(interval) ? Math.min(5, Math.max(0.1, interval)) : defaults.intervalSeconds,
    };
  } catch {
    return defaults;
  }
}

export async function loadSettings(activity) {
  state.settings = readSettings(activity);
  const isLetters = activity === "letters";
  const isUrdu = activity === "urdu";
  const minimum = isLetters || isUrdu ? 1 : 0;
  const maximum = isLetters ? 26 : isUrdu ? 39 : 99;
  const start = isLetters ? state.settings.minValue - 64 : isUrdu ? state.settings.minValue + 1 : state.settings.minValue;
  const end = isLetters ? state.settings.maxValue - 64 : isUrdu ? state.settings.maxValue + 1 : state.settings.maxValue;

  elements.rangeStart.min = String(minimum);
  elements.rangeStart.max = String(maximum);
  elements.rangeEnd.min = String(minimum);
  elements.rangeEnd.max = String(maximum);
  elements.rangeStart.value = String(start);
  elements.rangeEnd.value = String(end);
  document.getElementById("range-label").textContent = isLetters ? "Letter range" : isUrdu ? "Urdu letter range" : "Number range";
  document.getElementById("range-hint").textContent = isLetters
    ? "1 is A, 26 is Z"
    : isUrdu
    ? "Choose any range from 1 to 39"
    : "Choose any range from 0 to 99";
  document.getElementById("setting-interval").value = String(state.settings.intervalSeconds);
  document.getElementById("setting-mode").value = state.settings.mode === "sequential" ? "sequential" : "random";
  return state.settings;
}

export function initializeSettings({ flashcards, accessControl }) {
  async function closeSettings() {
    elements.dialog.close();
    if (state.flashcardsWasRunning) {
      flashcards.resume();
    }
    state.flashcardsWasRunning = false;
    state.flashcardsWasVisible = false;
  }

  async function openSettings() {
    if (state.busy || !state.activeActivity) return;
    if (accessControl && !(await accessControl.authorizeParent())) return;
    state.flashcardsWasVisible = flashcards.isVisible();
    state.flashcardsWasRunning = flashcards.isRunning();
    if (state.flashcardsWasRunning) {
      flashcards.pause();
    }
    elements.dialog.showModal();
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (!state.activeActivity || state.busy) return;

    const first = Number(elements.rangeStart.value);
    const last = Number(elements.rangeEnd.value);
    const isLetters = state.activeActivity === "letters";
    const isUrdu = state.activeActivity === "urdu";
    const lower = isLetters || isUrdu ? 1 : 0;
    const upper = isLetters ? 26 : isUrdu ? 39 : 99;
    const note = document.getElementById("settings-message");
    const intervalSeconds = Number(document.getElementById("setting-interval").value);
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < lower || last > upper) {
      note.textContent = "Please choose a valid range.";
      return;
    }
    if (!Number.isFinite(intervalSeconds) || intervalSeconds < 0.1 || intervalSeconds > 5 || !Number.isInteger(intervalSeconds * 10)) {
      note.textContent = "Choose an interval from 0.1 to 5 seconds.";
      return;
    }

    const offset = isLetters ? 64 : isUrdu ? -1 : 0;
    setBusy(true);
    try {
      const settings = {
        minValue: Math.min(first, last) + offset,
        maxValue: Math.max(first, last) + offset,
        intervalSeconds,
        mode: document.getElementById("setting-mode").value,
      };
      localStorage.setItem(settingsKey(state.activeActivity), JSON.stringify(settings));
      state.settings = settings;
      if (state.flashcardsWasVisible) {
        await flashcards.restart(state.flashcardsWasRunning);
      }
      elements.dialog.close();
      state.flashcardsWasRunning = false;
      state.flashcardsWasVisible = false;
    } catch (error) {
      note.textContent = String(error);
    } finally {
      setBusy(false);
    }
  }

  document.querySelectorAll("[data-open-settings]").forEach(button => {
    button.addEventListener("click", openSettings);
  });
  document.getElementById("settings-close").addEventListener("click", closeSettings);
  document.getElementById("settings-cancel").addEventListener("click", closeSettings);
  elements.dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeSettings();
  });
  elements.settingsForm.addEventListener("submit", saveSettings);
}
