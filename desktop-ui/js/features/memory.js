import { createSoundPlayer } from "../core/sound.js";
import { state } from "../core/state.js";
import { showScreen } from "../core/ui.js";
import { getMemoryDifficulty } from "./memoryDifficulty.js";

const screen = document.getElementById("memory-screen");
const grid = document.getElementById("memory-grid");
const boardFrame = document.getElementById("memory-board-frame");
const levelLabel = document.getElementById("memory-level");
const livesDisplay = document.getElementById("memory-lives");
const lifeIndicators = Array.from(livesDisplay.querySelectorAll(".memory-life"));
const result = document.getElementById("memory-result");
const restartButton = document.getElementById("memory-restart");
const soundButton = document.getElementById("memory-sound");
const startingLives = lifeIndicators.length;
const missesPerLife = 3;
const soundStorageKey = "pipsprout-memory-sound";
const playSound = createSoundPlayer({
  preview: [
    [523, 0, 0.06, "square", 0.015],
    [659, 0.08, 0.07, "triangle", 0.015],
  ],
  correct: [[698, 0, 0.055, "square", 0.014]],
  wrong: [[247, 0, 0.11, "triangle", 0.018]],
  lifeLost: [
    [330, 0, 0.09, "triangle", 0.018],
    [262, 0.1, 0.12, "triangle", 0.018],
  ],
  level: [
    [587, 0, 0.06, "square", 0.016],
    [784, 0.09, 0.11, "triangle", 0.016],
  ],
  complete: [
    [523, 0, 0.08, "square", 0.018],
    [659, 0.1, 0.08, "square", 0.018],
    [784, 0.2, 0.14, "triangle", 0.018],
  ],
});

let tiles = [];
let pattern = new Set();
let selected = new Set();
let level = 1;
let livesRemaining = startingLives;
let missesThisLevel = 0;
let timerId = null;
let running = false;
let acceptingInput = false;
let soundEnabled = localStorage.getItem(soundStorageKey) !== "off";

function clearTimer() {
  if (timerId !== null) {
    window.clearTimeout(timerId);
    timerId = null;
  }
}

function updateSoundButton() {
  soundButton.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
}

function buildGrid(side) {
  const tileCount = side * side;
  if (tiles.length !== tileCount) {
    grid.replaceChildren();
    tiles = Array.from({ length: tileCount }, (_, index) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "memory-tile";
      tile.disabled = true;
      tile.draggable = false;
      tile.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        selectTile(index);
      });
      tile.addEventListener("click", event => {
        if (event.detail !== 0) return;
        selectTile(index);
      });
      tile.addEventListener("dragstart", event => event.preventDefault());
      grid.appendChild(tile);
      return tile;
    });
  }
  grid.style.gridTemplateColumns = `repeat(${side}, minmax(0, 1fr))`;
}

function choosePattern(size) {
  const cells = new Set();
  while (cells.size < size) {
    cells.add(Math.floor(Math.random() * tiles.length));
  }
  return cells;
}

function updateLevel() {
  levelLabel.textContent = String(level);
}

function setPhase(phase) {
  boardFrame.dataset.phase = phase;
}

function updateLives() {
  lifeIndicators.forEach((life, index) => {
    life.classList.toggle("is-lost", index >= livesRemaining);
  });
}

function showPattern() {
  if (!running || screen.hidden) return;
  clearTimer();
  acceptingInput = false;
  selected = new Set();
  const { side, targetCount, previewMs } = getMemoryDifficulty(level);
  buildGrid(side);
  pattern = choosePattern(targetCount);
  playSound("preview", soundEnabled);
  setPhase("watch");
  tiles.forEach((tile, index) => {
    tile.disabled = true;
    tile.classList.remove("is-lit", "is-correct", "is-wrong", "is-missed");
    if (pattern.has(index)) tile.classList.add("is-lit");
  });
  timerId = window.setTimeout(() => {
    timerId = null;
    if (!running || screen.hidden) return;
    setPhase("recall");
    tiles.forEach(tile => {
      tile.classList.remove("is-lit");
      tile.disabled = false;
    });
    acceptingInput = true;
  }, previewMs);
}

function finish(message, outcome) {
  running = false;
  acceptingInput = false;
  clearTimer();
  if (outcome === "lives-used") {
    setPhase("failed");
  } else if (outcome === "board-cleared") {
    setPhase("success");
  }
  tiles.forEach(tile => {
    tile.disabled = true;
  });
  result.textContent = message;
  restartButton.hidden = false;
}

function selectTile(index) {
  const tile = tiles[index];
  if (!running || !acceptingInput || !tile || tile.disabled || selected.has(index)) return;
  if (!pattern.has(index)) {
    playSound("wrong", soundEnabled);
    tile.classList.add("is-wrong");
    tile.disabled = true;
    missesThisLevel += 1;
    updateLives();
    if (missesThisLevel < missesPerLife) {
      setPhase("recall");
      return;
    }

    acceptingInput = false;
    livesRemaining -= 1;
    missesThisLevel = 0;
    setPhase("retry");
    updateLives();
    pattern.forEach(target => {
      if (!selected.has(target)) tiles[target].classList.add("is-missed");
    });
    tiles.forEach(item => {
      item.disabled = true;
    });
    if (livesRemaining === 0) {
      finish("Try again", "lives-used");
    } else {
      playSound("lifeLost", soundEnabled);
      timerId = window.setTimeout(showPattern, 900);
    }
    return;
  }

  selected.add(index);
  playSound("correct", soundEnabled);
  tile.classList.add("is-correct");
  if (selected.size !== pattern.size) return;

  acceptingInput = false;
  tiles.forEach(item => {
    item.disabled = true;
  });
  missesThisLevel = 0;
  setPhase("success");
  if (pattern.size === tiles.length) {
    playSound("complete", soundEnabled);
    finish("All tiles matched!", "board-cleared");
    return;
  }
  playSound("level", soundEnabled);
  timerId = window.setTimeout(() => {
    timerId = null;
    level += 1;
    updateLevel();
    showPattern();
  }, 450);
}

function startGame() {
  clearTimer();
  level = 1;
  livesRemaining = startingLives;
  missesThisLevel = 0;
  running = true;
  acceptingInput = false;
  result.textContent = "";
  restartButton.hidden = true;
  updateLevel();
  updateLives();
  showScreen("memory");
  showPattern();
}

function stop() {
  clearTimer();
  running = false;
  acceptingInput = false;
}

export function initializeMemory({ flashcards }) {
  updateSoundButton();
  document.querySelector("[data-memory-game]").addEventListener("click", () => {
    if (state.busy) return;
    flashcards.stop();
    startGame();
  });
  restartButton.addEventListener("click", startGame);
  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem(soundStorageKey, soundEnabled ? "on" : "off");
    updateSoundButton();
  });
  return { startGame, stop };
}
