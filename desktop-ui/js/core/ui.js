import { state } from "./state.js";

const screens = {
  home: document.getElementById("home-screen"),
  flashcards: document.getElementById("flashcards-screen"),
  memory: document.getElementById("memory-screen"),
  tetris: document.getElementById("tetris-screen"),
  slidingPuzzle: document.getElementById("sliding-puzzle-screen"),
  dashboard: document.getElementById("dashboard-screen"),
};

export const elements = {
  dialog: document.getElementById("settings-dialog"),
  settingsForm: document.getElementById("settings-form"),
  rangeStart: document.getElementById("range-start"),
  rangeEnd: document.getElementById("range-end"),
};

export function showScreen(name) {
  document.getElementById("app-error").hidden = true;
  Object.keys(screens).forEach(key => {
    screens[key].hidden = key !== name;
  });
}

export function showError(error) {
  console.error(error);
  const message = typeof error === "string" ? error : "Something went wrong. Your learning data has not been changed.";
  const appError = document.getElementById("app-error");
  appError.textContent = message;
  appError.hidden = false;
}

export function setBusy(value) {
  if (value) {
    if (state.busy) {
      state.busyDepth += 1;
      return;
    }
    state.buttonStatesBeforeBusy = Array.from(document.querySelectorAll("button")).map(button => ({ button, disabled: button.disabled }));
    state.busyDepth = 1;
    state.busy = true;
  } else {
    state.busyDepth = Math.max(0, state.busyDepth - 1);
    if (state.busyDepth > 0) return;
    state.busy = false;
  }

  document.querySelectorAll("button").forEach(button => {
    button.disabled = state.busy;
  });
  if (!state.busy) {
    if (state.buttonStatesBeforeBusy) {
      state.buttonStatesBeforeBusy.forEach(({ button, disabled }) => {
        if (button.isConnected) button.disabled = disabled;
      });
      state.buttonStatesBeforeBusy = null;
    }
  }
}

