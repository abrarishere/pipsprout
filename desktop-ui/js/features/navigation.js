import { state } from "../core/state.js";
import { showScreen } from "../core/ui.js";

export function initializeNavigation({ flashcards, memory, tetris, slidingPuzzle, accessControl }) {
  function stopActivities() {
    flashcards.stop();
    memory.stop();
    tetris.stop();
    slidingPuzzle.stop();
  }

  function goHome() {
    if (state.busy) return;
    stopActivities();
    showScreen("home");
  }

  document.getElementById("flashcards-home").addEventListener("click", goHome);
  document.getElementById("memory-home").addEventListener("click", goHome);
  document.getElementById("tetris-home").addEventListener("click", goHome);
  document.getElementById("sliding-puzzle-home").addEventListener("click", goHome);
  document.getElementById("dashboard-home").addEventListener("click", goHome);
  document.getElementById("home-link").addEventListener("click", event => {
    event.preventDefault();
    goHome();
  });
  document.getElementById("dashboard-button").addEventListener("click", async () => {
    if (state.busy || !(await accessControl.authorizeParent())) return;
    stopActivities();
    showScreen("dashboard");
  });
}
