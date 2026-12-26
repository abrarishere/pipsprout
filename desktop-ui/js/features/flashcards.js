import { state } from "../core/state.js";
import { setBusy, showError, showScreen } from "../core/ui.js";
import { loadSettings } from "./settings.js";

const screen = document.getElementById("flashcards-screen");
const stage = document.getElementById("flashcards-stage");
const pauseButton = document.getElementById("flashcards-pause");
const urduLetters = [
  "ا",
  "ب",
  "پ",
  "ت",
  "ٹ",
  "ث",
  "ج",
  "چ",
  "ح",
  "خ",
  "د",
  "ڈ",
  "ذ",
  "ر",
  "ڑ",
  "ز",
  "ژ",
  "س",
  "ش",
  "ص",
  "ض",
  "ط",
  "ظ",
  "ع",
  "غ",
  "ف",
  "ق",
  "ک",
  "گ",
  "ل",
  "م",
  "ن",
  "ں",
  "و",
  "ہ",
  "ھ",
  "ء",
  "ی",
  "ے",
];

function closeTimer() {
  if (state.flashcardTimerId !== null) {
    window.clearTimeout(state.flashcardTimerId);
    state.flashcardTimerId = null;
  }
}

function setPauseState(paused) {
  pauseButton.innerHTML = paused ? "<span aria-hidden=\"true\">▶</span>" : "<span aria-hidden=\"true\">Ⅱ</span>";
  pauseButton.setAttribute("aria-label", paused ? "Resume flashcards" : "Pause flashcards");
  pauseButton.setAttribute("aria-pressed", String(paused));
}

function shuffle(values) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [values[index], values[swap]] = [values[swap], values[index]];
  }
  return values;
}

function makeDeck(activity, settings) {
  if (activity === "urdu") {
    const values = urduLetters.slice(settings.minValue, settings.maxValue + 1);
    return settings.mode === "sequential" ? values : shuffle(values);
  }

  const values = [];
  for (let value = settings.minValue; value <= settings.maxValue; value += 1) {
    values.push(activity === "letters" ? String.fromCharCode(value) : String(value));
  }
  return settings.mode === "sequential" ? values : shuffle(values);
}

function showCard() {
  stage.textContent = state.flashcardValues[state.flashcardIndex];
}

function scheduleNext() {
  closeTimer();
  const delay = state.flashcardRemainingMs > 0 ? state.flashcardRemainingMs : state.settings.intervalSeconds * 1000;
  state.flashcardRemainingMs = delay;
  state.flashcardDeadline = Date.now() + delay;
  state.flashcardTimerId = window.setTimeout(() => {
    state.flashcardTimerId = null;
    state.flashcardRemainingMs = 0;
    advance();
  }, delay);
}

function advance() {
  state.flashcardIndex += 1;
  if (state.flashcardIndex >= state.flashcardValues.length) {
    state.flashcardIndex = 0;
    if (state.settings.mode !== "sequential") {
      state.flashcardValues = shuffle(state.flashcardValues);
    }
  }
  showCard();
  scheduleNext();
}

async function begin(activity) {
  if (state.busy) return;
  setBusy(true);
  state.activeActivity = activity;
  try {
    await loadSettings(activity);
    state.flashcardValues = makeDeck(activity, state.settings);
    state.flashcardIndex = 0;
    state.flashcardRemainingMs = 0;
    state.flashcardsPaused = false;
    stage.dir = activity === "urdu" ? "rtl" : "ltr";
    stage.lang = activity === "urdu" ? "ur" : "en";
    stage.classList.toggle("urdu-stage", activity === "urdu");
    document.getElementById("flashcards-title").textContent = activity === "urdu"
      ? "Urdu letters"
      : activity === "letters"
        ? "Letter flashcards"
        : "Number flashcards";
    setPauseState(false);
    showCard();
    showScreen("flashcards");
    scheduleNext();
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

function pause() {
  if (!isRunning()) return;
  state.flashcardRemainingMs = Math.max(0, state.flashcardDeadline - Date.now());
  closeTimer();
  state.flashcardsPaused = true;
  setPauseState(true);
}

function resume() {
  if (!isVisible() || !state.flashcardsPaused) return;
  state.flashcardsPaused = false;
  setPauseState(false);
  scheduleNext();
}

async function restart(shouldResume) {
  if (!isVisible() || !state.activeActivity) return;
  closeTimer();
  await loadSettings(state.activeActivity);
  state.flashcardValues = makeDeck(state.activeActivity, state.settings);
  state.flashcardIndex = 0;
  state.flashcardRemainingMs = 0;
  state.flashcardsPaused = true;
  showCard();
  if (shouldResume) resume();
}

function stop() {
  closeTimer();
  state.flashcardValues = [];
  state.flashcardIndex = 0;
  state.flashcardRemainingMs = 0;
  state.flashcardsPaused = false;
}

function isVisible() {
  return !screen.hidden;
}

function isRunning() {
  return isVisible() && state.flashcardValues.length > 0 && !state.flashcardsPaused;
}

export function initializeFlashcards() {
  document.querySelectorAll("[data-flashcard-activity]").forEach(button => {
    button.addEventListener("click", () => begin(button.dataset.flashcardActivity));
  });
  pauseButton.addEventListener("click", () => {
    if (state.flashcardsPaused) resume();
    else pause();
  });
  return { begin, pause, resume, restart, stop, isVisible, isRunning };
}
