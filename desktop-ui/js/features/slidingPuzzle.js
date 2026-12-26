import { state } from "../core/state.js";
import { showScreen } from "../core/ui.js";

const screen = document.getElementById("sliding-puzzle-screen");
const boardElement = document.getElementById("sliding-puzzle-board");
const movesLabel = document.getElementById("sliding-puzzle-moves");
const timeLabel = document.getElementById("sliding-puzzle-time");
const statusLabel = document.getElementById("sliding-puzzle-status");
const sizeSelect = document.getElementById("sliding-puzzle-size");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const tileButtons = new Map();
let size = Number(sizeSelect.value);
let board = [];
let moves = 0;
let complete = false;
let startedAt = 0;
let timerId = null;
let drag = null;

const tapSlopPx = 10;
const swipeMinPx = 24;

const keyDirections = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

function emptyIndex() {
  return board.indexOf(0);
}

function isSolved() {
  return board.every((value, index) => value === (index === size * size - 1 ? 0 : index + 1));
}

function updateTime() {
  const elapsed = startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0;
  const minutes = Math.floor(elapsed / 60);
  const seconds = String(elapsed % 60).padStart(2, "0");
  timeLabel.textContent = `${minutes}:${seconds}`;
}

function startTimer() {
  if (timerId !== null || complete) return;
  startedAt = Date.now();
  updateTime();
  timerId = window.setInterval(updateTime, 1000);
}

function stopTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

/**
 * The run of tiles between a tile and the gap in the same row or column,
 * ordered from the gap outwards, plus the direction they would travel.
 */
function lineFor(value) {
  const from = board.indexOf(value);
  const empty = emptyIndex();
  const rows = Math.floor(empty / size) - Math.floor(from / size);
  const columns = (empty % size) - (from % size);
  if (from < 0 || (rows !== 0 && columns !== 0)) return null;
  const dx = Math.sign(columns);
  const dy = Math.sign(rows);
  const step = dy * size + dx;
  const values = [];
  for (let index = empty - step; values.length < Math.abs(rows + columns); index -= step) {
    values.push(board[index]);
  }
  return { values, dx, dy };
}

function render() {
  board.forEach((value, index) => {
    if (value === 0) return;
    const tile = tileButtons.get(value);
    const movable = !complete && lineFor(value) !== null;
    tile.style.gridRow = String(Math.floor(index / size) + 1);
    tile.style.gridColumn = String((index % size) + 1);
    tile.classList.toggle("is-movable", movable);
    tile.classList.toggle("is-home", value === index + 1);
    tile.setAttribute("aria-disabled", String(!movable));
  });
  movesLabel.textContent = String(moves);
  statusLabel.textContent = complete ? "Solved" : "";
}

/* ---------- Animation (transform and opacity only, for weak phones) ---------- */

function animate(element, keyframes, options) {
  if (reducedMotion.matches || !element.animate) return null;
  return element.animate(keyframes, { fill: "backwards", ...options });
}

function cancelMotion(tile) {
  tile.getAnimations?.().forEach(animation => animation.cancel());
  tile.style.transform = "";
}

/** Distance between neighbouring cells. */
function pitch(tile) {
  const gap = parseFloat(getComputedStyle(boardElement).columnGap) || 0;
  return { x: tile.offsetWidth + gap, y: tile.offsetHeight + gap };
}

/** A fading copy of the cell a tile just left: the comet tail. */
function leaveTrail(index, delay) {
  if (reducedMotion.matches || !boardElement.animate) return;
  const trail = document.createElement("span");
  trail.className = "sliding-puzzle-trail";
  trail.setAttribute("aria-hidden", "true");
  trail.style.gridRow = String(Math.floor(index / size) + 1);
  trail.style.gridColumn = String((index % size) + 1);
  boardElement.appendChild(trail);
  animate(trail, [
    { opacity: 0.75, transform: "scale(0.96)" },
    { opacity: 0, transform: "scale(0.35) rotate(45deg)" },
  ], { duration: 380, delay, easing: "ease-out" }).onfinish = () => trail.remove();
}

/** Stretch while travelling, overshoot, squash on landing, settle. */
function jelly(tile, offsetX, offsetY, delay) {
  const horizontal = offsetX !== 0;
  const scale = (along, across) => (horizontal ? `scale(${along}, ${across})` : `scale(${across}, ${along})`);
  const at = factor => `translate3d(${offsetX * factor}px, ${offsetY * factor}px, 0)`;
  animate(tile, [
    { transform: `${at(1)} ${scale(1, 1)}` },
    { transform: `${at(0.45)} ${scale(1.18, 0.84)}`, offset: 0.3 },
    { transform: `${at(-0.09)} ${scale(0.86, 1.12)}`, offset: 0.6 },
    { transform: `${at(0.03)} ${scale(1.07, 0.95)}`, offset: 0.8 },
    { transform: `${at(0)} ${scale(1, 1)}` },
  ], { duration: 340, delay, easing: "ease-out" });
}

/** A quick head shake for a tile that cannot move. */
function nope(tile) {
  cancelMotion(tile);
  animate(tile, [0, -7, 6, -4, 2, 0].map(degrees => ({ transform: `rotate(${degrees}deg)` })), { duration: 300 });
}

/** Tiles burst out of the middle of the board and spin into place. */
function dealIn() {
  const middle = (size - 1) / 2;
  board.forEach((value, index) => {
    if (value === 0) return;
    const tile = tileButtons.get(value);
    const cell = pitch(tile);
    const x = (middle - (index % size)) * cell.x;
    const y = (middle - Math.floor(index / size)) * cell.y;
    const spin = index % 2 ? 200 : -200;
    animate(tile, [
      { transform: `translate3d(${x}px, ${y}px, 0) scale(0.1) rotate(${spin}deg)`, opacity: 0 },
      { transform: "translate3d(0, 0, 0) scale(1.12) rotate(0deg)", opacity: 1, offset: 0.75 },
      { transform: "none", opacity: 1 },
    ], { duration: 430, delay: index * 22, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" });
  });
}

/** Diagonal wave of flipping tiles when the puzzle is solved. */
function celebrate() {
  board.forEach((value, index) => {
    if (value === 0) return;
    const wave = Math.floor(index / size) + (index % size);
    animate(tileButtons.get(value), [
      { transform: "perspective(500px) rotateY(0deg) scale(1)" },
      { transform: "perspective(500px) rotateY(180deg) scale(1.2) translateY(-8px)", offset: 0.5 },
      { transform: "perspective(500px) rotateY(360deg) scale(1)" },
    ], { duration: 700, delay: 340 + wave * 90, easing: "ease-in-out", fill: "none" });
  });
}

/* ---------- Moves ---------- */

/**
 * Moves a run of tiles one cell into the gap.
 * @param {number} progress how far (0 to 1) a drag already carried them
 */
function slideLine(line, progress = 0) {
  if (complete || !line) return;
  if (moves === 0) startTimer();
  const travelled = line.values.map((value, order) => {
    const tile = tileButtons.get(value);
    cancelMotion(tile);
    const from = board.indexOf(value);
    const empty = emptyIndex();
    [board[from], board[empty]] = [board[empty], board[from]];
    return { tile, from, order };
  });
  moves += line.values.length;
  complete = isSolved();
  if (complete) {
    stopTimer();
    updateTime();
    tileButtons.forEach(tile => {
      tile.disabled = true;
    });
  }
  render();

  const cell = pitch(travelled[0].tile);
  travelled.forEach(({ tile, order }) => {
    const delay = progress ? 0 : order * 45;
    jelly(tile, -line.dx * cell.x * (1 - progress), -line.dy * cell.y * (1 - progress), delay);
  });
  const last = travelled[travelled.length - 1];
  leaveTrail(last.from, last.order * 45);
  if (complete) celebrate();
}

/** Moves the neighbour of the gap in the given direction (keys and swipes). */
function slideTowards(dx, dy) {
  const empty = emptyIndex();
  const row = Math.floor(empty / size) - dy;
  const column = (empty % size) - dx;
  if (row < 0 || row >= size || column < 0 || column >= size) return null;
  const value = board[row * size + column];
  slideLine(lineFor(value));
  return value;
}

/* ---------- Gestures ---------- */

function dragProgress(current, x, y) {
  const along = (x - current.x) * current.line.dx + (y - current.y) * current.line.dy;
  const length = current.line.dx ? current.cell.x : current.cell.y;
  return { along, progress: Math.min(1, Math.max(0, along / length)) };
}

function releaseDrag() {
  if (!drag) return null;
  const current = drag;
  drag = null;
  current.line?.values.forEach(value => tileButtons.get(value)?.classList.remove("is-dragging"));
  return current;
}

function springBack(current) {
  current.line?.values.forEach(value => {
    const tile = tileButtons.get(value);
    const from = tile.style.transform;
    tile.style.transform = "";
    if (from) {
      animate(tile, [{ transform: from }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.3, 1.8, 0.5, 1)" });
    }
  });
}

function onPointerDown(event) {
  if (complete || drag || !event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  const tile = event.target.closest(".sliding-puzzle-tile");
  const value = tile ? Number(tile.textContent) : 0;
  const line = tile ? lineFor(value) : null;
  if (tile) cancelMotion(tile);
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    time: event.timeStamp,
    value,
    line,
    cell: line ? pitch(tile) : null,
    moved: false,
  };
  try {
    boardElement.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer may already be gone */
  }
}

function onPointerMove(event) {
  if (!drag || event.pointerId !== drag.id) return;
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > tapSlopPx) drag.moved = true;
  if (!drag.moved || !drag.line) return;
  const { progress } = dragProgress(drag, event.clientX, event.clientY);
  const { dx, dy, values } = drag.line;
  values.forEach(value => {
    const tile = tileButtons.get(value);
    cancelMotion(tile);
    tile.classList.add("is-dragging");
    tile.style.transform = `translate3d(${dx * progress * drag.cell.x}px, ${dy * progress * drag.cell.y}px, 0) scale(1.05)`;
  });
}

function onPointerUp(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const current = releaseDrag();
  const x = event.clientX - current.x;
  const y = event.clientY - current.y;
  const moved = current.moved || Math.hypot(x, y) > tapSlopPx;

  if (!moved) {
    if (current.line) slideLine(current.line);
    else if (current.value) nope(tileButtons.get(current.value));
    return;
  }
  if (current.line) {
    const { along, progress } = dragProgress(current, event.clientX, event.clientY);
    const flick = along > swipeMinPx && event.timeStamp - current.time < 250;
    if (progress > 0.35 || flick) slideLine(current.line, progress);
    else springBack(current);
    return;
  }
  // A swipe that started anywhere else on the board.
  if (Math.max(Math.abs(x), Math.abs(y)) < swipeMinPx) return;
  const horizontal = Math.abs(x) > Math.abs(y);
  const value = slideTowards(horizontal ? Math.sign(x) : 0, horizontal ? 0 : Math.sign(y));
  if (value === null && current.value) nope(tileButtons.get(current.value));
}

function onPointerCancel(event) {
  if (!drag || event.pointerId !== drag.id) return;
  springBack(releaseDrag());
}

/* ---------- Game ---------- */

function buildTiles() {
  boardElement.replaceChildren();
  tileButtons.clear();
  boardElement.style.setProperty("--puzzle-size", String(size));
  for (let value = 1; value < size * size; value += 1) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "sliding-puzzle-tile";
    tile.textContent = String(value);
    tile.setAttribute("aria-label", `Tile ${value}`);
    // Pointers are handled on the board; this covers Enter and Space.
    tile.addEventListener("click", event => {
      if (event.detail === 0) slideLine(lineFor(value));
    });
    tileButtons.set(value, tile);
    boardElement.appendChild(tile);
  }
}

function shuffleBoard() {
  board = Array.from({ length: size * size }, (_, index) => (index + 1) % (size * size));
  let previousEmpty = -1;
  const shuffleSteps = size * size * 15;
  for (let step = 0; step < shuffleSteps; step += 1) {
    const empty = emptyIndex();
    const neighbors = [];
    if (empty >= size) neighbors.push(empty - size);
    if (empty < size * (size - 1)) neighbors.push(empty + size);
    if (empty % size > 0) neighbors.push(empty - 1);
    if (empty % size < size - 1) neighbors.push(empty + 1);
    const options = neighbors.filter(index => index !== previousEmpty);
    const tileIndex = options[Math.floor(Math.random() * options.length)];
    [board[empty], board[tileIndex]] = [board[tileIndex], board[empty]];
    previousEmpty = empty;
  }
  if (isSolved()) return shuffleBoard();
}

function startGame() {
  stopTimer();
  releaseDrag();
  size = Number(sizeSelect.value);
  complete = false;
  moves = 0;
  startedAt = 0;
  buildTiles();
  shuffleBoard();
  showScreen("slidingPuzzle");
  render();
  updateTime();
  dealIn();
}

function stop() {
  stopTimer();
  releaseDrag();
  complete = false;
}

function handleKeydown(event) {
  if (screen.hidden || complete || document.querySelector("dialog[open]")) return;
  const direction = keyDirections[event.code];
  if (!direction) return;
  event.preventDefault();
  // Arrow keys move the gap, so the tile travels the opposite way.
  const value = slideTowards(-direction[0], -direction[1]);
  if (value !== null) tileButtons.get(value).focus({ preventScroll: true });
}

export function initializeSlidingPuzzle({ flashcards, memory, tetris }) {
  document.querySelector("[data-sliding-puzzle]").addEventListener("click", () => {
    if (state.busy) return;
    flashcards.stop();
    memory.stop();
    tetris.stop();
    startGame();
  });
  document.getElementById("sliding-puzzle-shuffle").addEventListener("click", startGame);
  sizeSelect.addEventListener("change", startGame);
  boardElement.addEventListener("pointerdown", onPointerDown);
  boardElement.addEventListener("pointermove", onPointerMove);
  boardElement.addEventListener("pointerup", onPointerUp);
  boardElement.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("keydown", handleKeydown);

  return { startGame, stop };
}
