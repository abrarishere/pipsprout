import { createSoundPlayer } from "../core/sound.js";
import { state } from "../core/state.js";
import { showScreen } from "../core/ui.js";
import { TETRIS_SHAPES } from "./tetrisPieces.js";

/** @type {HTMLElement | null} */
const screen = document.getElementById("tetris-screen");
/** @type {HTMLCanvasElement} */
const boardCanvas = document.getElementById("tetris-board");
/** @type {CanvasRenderingContext2D} */
const boardContext = boardCanvas.getContext("2d", { alpha: false });
/** @type {HTMLCanvasElement} */
const nextCanvas = document.getElementById("tetris-next");
/** @type {CanvasRenderingContext2D} */
const nextContext = nextCanvas.getContext("2d", { alpha: false });
/** @type {HTMLElement | null} */
const scoreLabel = document.getElementById("tetris-score");
/** @type {HTMLElement | null} */
const linesLabel = document.getElementById("tetris-lines");
/** @type {HTMLElement | null} */
const levelLabel = document.getElementById("tetris-level");
/** @type {HTMLElement | null} */
const toggleButton = document.getElementById("tetris-toggle");
/** @type {HTMLElement | null} */
const soundButton = document.getElementById("tetris-sound");
/** @type {HTMLButtonElement[]} */
const actionButtons = Array.from(document.querySelectorAll("[data-tetris-action]"));
const keyActions = {
  ArrowDown: stepDown,
  KeyS: stepDown,
  ArrowUp: rotatePiece,
  KeyW: rotatePiece,
  Space: hardDrop,
};
/** @type {string} */
const soundStorageKey = "pipsprout-tetris-sound";

/** @type {number} */
const columns = 10;
/** @type {number} */
const rows = 20;
/** @type {number} */
const cellSize = 30;
/** @type {number} */
const boardWidth = columns * cellSize;
/** @type {number} */
const boardHeight = rows * cellSize;
/** @type {number} */
const previewSize = 120;
/** @type {number} */
const dasDelayMs = 170;
/** @type {number} */
const arrIntervalMs = 70;
/** @type {number} */
const softDropIntervalMs = 55;
/** @type {number} */
const moveSoundCooldownMs = 55;

/** @type {HTMLCanvasElement} */
const gridCanvas = document.createElement("canvas");
gridCanvas.width = boardWidth;
gridCanvas.height = boardHeight;
/** @type {CanvasRenderingContext2D} */
const gridContext = gridCanvas.getContext("2d", { alpha: false });
/** @type {HTMLCanvasElement} */
const settledCanvas = document.createElement("canvas");
settledCanvas.width = boardWidth;
settledCanvas.height = boardHeight;
/** @type {CanvasRenderingContext2D} */
const settledContext = settledCanvas.getContext("2d", { alpha: false });

/** @type {(soundName: string, enabled: boolean) => void} */
const playSound = createSoundPlayer({
  move: [[440, 0, 0.04, "square", 0.01]],
  rotate: [
    [587, 0, 0.06, "square", 0.014],
    [784, 0.065, 0.05, "triangle", 0.012],
  ],
  lock: [[330, 0, 0.065, "triangle", 0.016]],
  line: [
    [523, 0, 0.065, "square", 0.016],
    [659, 0.075, 0.065, "square", 0.016],
    [784, 0.15, 0.09, "triangle", 0.016],
  ],
  drop: [
    [392, 0, 0.075, "square", 0.016],
    [262, 0.065, 0.085, "triangle", 0.014],
  ],
  gameOver: [
    [330, 0, 0.11, "triangle", 0.018],
    [262, 0.13, 0.11, "triangle", 0.018],
    [196, 0.26, 0.18, "triangle", 0.018],
  ],
});

/**
 * @typedef {{
 *   fill: string,
 *   border: string,
 *   shine: string,
 *   ghostFill: string,
 *   ghostBorder: string,
 * }} PiecePalette
 */

/** @type {Record<string, PiecePalette>} */
const pastelPalette = {
  I: { fill: "#8fd3e8", border: "#6cb8d0", shine: "#bfe8f5", ghostFill: "rgba(143, 211, 232, 0.24)", ghostBorder: "rgba(108, 184, 208, 0.65)" },
  O: { fill: "#f7d47c", border: "#dfb856", shine: "#fbe8b3", ghostFill: "rgba(247, 212, 124, 0.26)", ghostBorder: "rgba(223, 184, 86, 0.68)" },
  T: { fill: "#cfa8f5", border: "#b084de", shine: "#e6d2fa", ghostFill: "rgba(207, 168, 245, 0.25)", ghostBorder: "rgba(176, 132, 222, 0.68)" },
  S: { fill: "#9be0b5", border: "#76c594", shine: "#c8f0d7", ghostFill: "rgba(155, 224, 181, 0.25)", ghostBorder: "rgba(118, 197, 148, 0.68)" },
  Z: { fill: "#f7a3a8", border: "#dc7c82", shine: "#fcd0d3", ghostFill: "rgba(247, 163, 168, 0.25)", ghostBorder: "rgba(220, 124, 130, 0.68)" },
  J: { fill: "#9eb8f7", border: "#7998e0", shine: "#cbd9fc", ghostFill: "rgba(158, 184, 247, 0.25)", ghostBorder: "rgba(121, 152, 224, 0.68)" },
  L: { fill: "#f9be8b", border: "#df9d65", shine: "#fcdec2", ghostFill: "rgba(249, 190, 139, 0.26)", ghostBorder: "rgba(223, 157, 101, 0.68)" },
};

/**
 * @typedef {{ type: string, x: number, y: number, rotation: number }} TetrisPiece
 * @typedef {{ direction: -1 | 1, startedAt: number, lastRepeatAt: number }} HorizontalRepeatState
 * @typedef {{ startedAt: number, lastRepeatAt: number }} SoftDropRepeatState
 */

/** @type {string[]} */
const pieceTypes = Object.keys(TETRIS_SHAPES);
/** All four rotations of every piece, computed once to avoid per-frame garbage. */
const rotations = Object.fromEntries(pieceTypes.map(type => {
  let points = TETRIS_SHAPES[type];
  return [type, [0, 1, 2, 3].map(turn => {
    if (type === "O") return TETRIS_SHAPES.O;
    if (turn > 0) points = points.map(([x, y]) => [3 - y, x]);
    const minX = Math.min(...points.map(([x]) => x));
    const minY = Math.min(...points.map(([, y]) => y));
    return points.map(([x, y]) => [x - minX, y - minY]);
  })];
}));
/** @type {() => string[][]} */
const emptyBoard = () => Array.from({ length: rows }, () => Array(columns).fill(""));

/** @type {string[][]} */
let board = emptyBoard();
/** @type {string[]} */
let bag = [];
/** @type {TetrisPiece | null} */
let currentPiece = null;
/** @type {TetrisPiece | null} */
let nextPiece = null;
/** @type {boolean} */
let nextDirty = true;
/** @type {boolean} */
let boardDirty = true;
/** @type {number} */
let score = 0;
/** @type {number} */
let lines = 0;
/** @type {number} */
let level = 1;
/** @type {boolean} */
let running = false;
/** @type {boolean} */
let paused = false;
/** @type {boolean} */
let gameOver = false;
/** @type {boolean} */
let soundEnabled = localStorage.getItem(soundStorageKey) !== "off";
/** @type {number | null} */
let animationFrame = null;
/** @type {number} */
let previousFrame = 0;
/** @type {number} */
let dropElapsed = 0;
/** @type {HorizontalRepeatState | null} */
let repeatState = null;
/** @type {SoftDropRepeatState | null} */
let softDropRepeat = null;
/** @type {number} */
let lastMoveSoundAt = 0;

/** Reads a CSS custom property from the current theme. */
function themeColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Renders the static background grid once into the offscreen cache canvas. */
function buildStaticGridCache() {
  // Cache at the same resolution as the visible board, so blits are 1:1.
  resizeCanvas(gridCanvas, gridContext, boardWidth, boardHeight);
  resizeCanvas(settledCanvas, settledContext, boardWidth, boardHeight);
  gridContext.fillStyle = themeColor("--canvas-bg");
  gridContext.fillRect(0, 0, boardWidth, boardHeight);
  gridContext.strokeStyle = themeColor("--canvas-grid");
  gridContext.lineWidth = 1;
  gridContext.beginPath();

  for (let x = 0; x <= columns; x += 1) {
    const px = x * cellSize + 0.5;
    gridContext.moveTo(px, 0);
    gridContext.lineTo(px, boardHeight);
  }
  for (let y = 0; y <= rows; y += 1) {
    const py = y * cellSize + 0.5;
    gridContext.moveTo(0, py);
    gridContext.lineTo(boardWidth, py);
  }
  gridContext.stroke();
  rebuildSettledCache();
}

/** Rebuilds settled blocks only when the locked board changes. */
function rebuildSettledCache() {
  settledContext.drawImage(gridCanvas, 0, 0, boardWidth, boardHeight);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if (board[y][x]) drawCell(settledContext, x * cellSize, y * cellSize, cellSize, board[y][x]);
    }
  }
}

buildStaticGridCache();
window.addEventListener("themechange", () => {
  buildStaticGridCache();
  nextDirty = true;
  drawBoard();
  drawNextPiece();
});

/** @param {-1 | 1 | null} [direction=null] */
function stopHorizontalRepeat(direction = null) {
  if (!repeatState) return;
  if (direction === null || repeatState.direction === direction) {
    repeatState = null;
  }
}

/** Clears active soft-drop auto-repeat state. */
function stopSoftDropRepeat() {
  softDropRepeat = null;
}

/** Clears both horizontal and soft-drop repeat timers. */
function stopAllRepeats() {
  stopHorizontalRepeat();
  stopSoftDropRepeat();
}

/** Marks the board canvas as needing a redraw on the next frame. */
function requestBoardDraw() {
  boardDirty = true;
}

/** Starts the animation loop if a game is active and not already scheduled. */
function ensureLoopRunning() {
  if (animationFrame === null && running && !gameOver) {
    previousFrame = performance.now();
    animationFrame = window.requestAnimationFrame(frame);
  }
}

/**
 * Scales a canvas backing store for DPR and applies its transform.
 * @param {HTMLCanvasElement} canvas
 * @param {CanvasRenderingContext2D} context
 * @param {number} width
 * @param {number} height
 * @returns {boolean} True when backing dimensions changed.
 */
function resizeCanvas(canvas, context, width, height) {
  // 1.5x stays sharp enough and fills far fewer pixels than 2x on weak phones.
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const targetWidth = Math.round(width * scale);
  const targetHeight = Math.round(height * scale);
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    return true;
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  return false;
}

/** Syncs DPR scaling for both board and next-piece canvases. */
function syncCanvasScale() {
  if (resizeCanvas(boardCanvas, boardContext, boardWidth, boardHeight)) {
    buildStaticGridCache();
    boardDirty = true;
  }
  if (resizeCanvas(nextCanvas, nextContext, previewSize, previewSize)) {
    nextDirty = true;
  }
}

/** Updates the sound toggle button label. */
function updateSoundButton() {
  soundButton.textContent = soundEnabled ? "♫ On" : "♫ Off";
}

/** Refreshes score, lines, and level HUD elements. */
function updateHud() {
  scoreLabel.textContent = String(score);
  linesLabel.textContent = String(lines);
  levelLabel.textContent = String(level);
}

/** Updates disabled states and icon labels on game controls. */
function updateControls() {
  toggleButton.disabled = !running;
  actionButtons.forEach(button => {
    button.disabled = !running || paused || gameOver;
  });
  if (gameOver) {
    toggleButton.textContent = "↻";
  } else if (paused) {
    toggleButton.textContent = "▶";
  } else {
    toggleButton.textContent = "Ⅱ";
  }
}

/**
 * Draws the next piece type from a shuffled 7-bag queue.
 * @returns {string}
 */
function nextType() {
  if (!bag.length) {
    bag = pieceTypes.slice();
    for (let index = bag.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
    }
  }
  return bag.pop();
}

/**
 * Creates a spawn-positioned piece object.
 * @param {string} type
 * @returns {TetrisPiece}
 */
function createPiece(type) {
  return { type, x: 3, y: 0, rotation: 0 };
}

/**
 * Computes normalized cell offsets for a piece at a given rotation.
 * @param {TetrisPiece} piece
 * @param {number} [rotation=piece.rotation]
 * @returns {[number, number][]}
 */
function pieceCells(piece, rotation = piece.rotation) {
  return rotations[piece.type][rotation];
}

/**
 * Checks whether a piece collides with board walls, floor, or locked cells.
 * @param {TetrisPiece} piece
 * @param {number} [x=piece.x]
 * @param {number} [y=piece.y]
 * @param {number} [rotation=piece.rotation]
 * @returns {boolean}
 */
function collides(piece, x = piece.x, y = piece.y, rotation = piece.rotation) {
  return pieceCells(piece, rotation).some(([offsetX, offsetY]) => {
    const boardX = x + offsetX;
    const boardY = y + offsetY;
    return boardX < 0 || boardX >= columns || boardY >= rows || (boardY >= 0 && board[boardY][boardX] !== "");
  });
}

/**
 * Finds the lowest valid Y coordinate for the ghost piece preview.
 * @param {TetrisPiece} piece
 * @returns {number}
 */
function getDropY(piece) {
  let dropY = piece.y;
  while (!collides(piece, piece.x, dropY + 1)) {
    dropY += 1;
  }
  return dropY;
}

/**
 * Traces a rounded rectangle path on a 2D canvas context.
 * @param {CanvasRenderingContext2D} context
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 */
function drawRoundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

/**
 * Draws a single styled Tetris cell.
 * @param {CanvasRenderingContext2D} context
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {string} [type="I"]
 */
function drawCell(context, x, y, size, type = "I") {
  const palette = pastelPalette[type] || pastelPalette.I;
  const pad = Math.max(1.5, size * 0.06);
  const bx = x + pad;
  const by = y + pad;
  const bw = size - pad * 2;
  const bh = size - pad * 2;
  const radius = Math.max(3, size * 0.22);

  drawRoundedRect(context, bx, by, bw, bh, radius);
  context.fillStyle = palette.fill;
  context.fill();
  context.lineWidth = 1.25;
  context.strokeStyle = palette.border;
  context.stroke();

  const shineInset = Math.max(2.5, size * 0.16);
  const shineSize = Math.max(2, size * 0.22);
  drawRoundedRect(context, bx + shineInset, by + shineInset, shineSize, shineSize, 2);
  context.fillStyle = palette.shine;
  context.fill();
}

/**
 * Draws a dashed ghost cell for hard-drop landing preview.
 * @param {CanvasRenderingContext2D} context
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {string} [type="I"]
 */
function drawGhostCell(context, x, y, size, type = "I") {
  const palette = pastelPalette[type] || pastelPalette.I;
  const pad = Math.max(1.5, size * 0.06);
  const bx = x + pad;
  const by = y + pad;
  const bw = size - pad * 2;
  const bh = size - pad * 2;
  const radius = Math.max(3, size * 0.22);

  drawRoundedRect(context, bx, by, bw, bh, radius);
  context.fillStyle = palette.ghostFill;
  context.fill();
  context.lineWidth = 1.5;
  context.setLineDash([4, 3]);
  context.strokeStyle = palette.ghostBorder;
  context.stroke();
  context.setLineDash([]);
}

/**
 * Draws the full Tetris board, active piece, ghost, and overlays.
 */
function drawBoard() {
  boardContext.drawImage(settledCanvas, 0, 0, boardWidth, boardHeight);

  if (currentPiece && !gameOver) {
    const cells = pieceCells(currentPiece);
    const ghostY = getDropY(currentPiece);
    if (ghostY > currentPiece.y) {
      for (let i = 0; i < cells.length; i += 1) {
        const [x, y] = cells[i];
        const drawY = (ghostY + y) * cellSize;
        if (drawY >= 0) {
          drawGhostCell(boardContext, (currentPiece.x + x) * cellSize, drawY, cellSize, currentPiece.type);
        }
      }
    }
    for (let i = 0; i < cells.length; i += 1) {
      const [x, y] = cells[i];
      drawCell(boardContext, (currentPiece.x + x) * cellSize, (currentPiece.y + y) * cellSize, cellSize, currentPiece.type);
    }
  }

  if (paused || gameOver) {
    boardContext.fillStyle = themeColor("--canvas-veil");
    boardContext.fillRect(0, 0, boardWidth, boardHeight);
    boardContext.fillStyle = themeColor("--text");
    boardContext.textAlign = "center";
    boardContext.textBaseline = "middle";
    boardContext.font = '700 24px "Segoe UI", system-ui, sans-serif';
    boardContext.fillText(paused ? "Paused" : "Game over", boardWidth / 2, boardHeight / 2);
  }
}

/** Draws the next-piece preview canvas if marked dirty. */
function drawNextPiece() {
  if (!nextDirty) return;
  nextContext.fillStyle = themeColor("--surface");
  nextContext.fillRect(0, 0, previewSize, previewSize);
  if (!nextPiece) {
    nextDirty = false;
    return;
  }

  const points = pieceCells(nextPiece);
  const width = Math.max(...points.map(([x]) => x)) + 1;
  const height = Math.max(...points.map(([, y]) => y)) + 1;
  const size = 22;
  const offsetX = (previewSize - width * size) / 2;
  const offsetY = (previewSize - height * size) / 2;
  points.forEach(([x, y]) => drawCell(nextContext, offsetX + x * size, offsetY + y * size, size, nextPiece.type));
  nextDirty = false;
}

/**
 * Renders both board and next-piece canvases and clears dirty flags.
 */
function render() {
  drawBoard();
  drawNextPiece();
  boardDirty = false;
}

/** Transitions to game-over state and plays sound. */
function endGame() {
  stopAllRepeats();
  gameOver = true;
  paused = false;
  running = true;
  if (animationFrame !== null) {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  playSound("gameOver", soundEnabled);
  updateControls();
  render();
}

/** Spawns the next piece at the top and checks for immediate collision. */
function spawnPiece() {
  currentPiece = nextPiece || createPiece(nextType());
  currentPiece.x = 3;
  currentPiece.y = 0;
  currentPiece.rotation = 0;
  nextPiece = createPiece(nextType());
  nextDirty = true;
  if (collides(currentPiece)) endGame();
}

/**
 * Removes cleared rows, shifts board down, updates score/level, and spawns next piece.
 * @param {{ rows: { y: number, cells: string[] }[], toppedOut: boolean }} anim
 */
function finalizeLineClear(anim) {
  const fullSet = new Set(anim.rows.map(item => item.y));
  const remaining = board.filter((_, rowIndex) => !fullSet.has(rowIndex));
  const cleared = anim.rows.length;

  while (remaining.length < rows) remaining.unshift(Array(columns).fill(""));
  board = remaining;
  rebuildSettledCache();
  lines += cleared;
  level = Math.floor(lines / 10) + 1;
  score += [0, 100, 300, 500, 800][cleared] * level;
  updateHud();

  if (anim.toppedOut) {
    endGame();
    return;
  }
  spawnPiece();
  updateControls();
  requestBoardDraw();
}

/**
 * Clears completed rows immediately and spawns the next piece.
 * @param {number[]} fullRows
 * @param {boolean} toppedOut
 */
function triggerLineClear(fullRows, toppedOut) {
  stopAllRepeats();
  const clearedRows = { rows: fullRows.map(y => ({ y, cells: board[y].slice() })), toppedOut };
  currentPiece = null;
  playSound("line", soundEnabled);
  finalizeLineClear(clearedRows);
}

/** Locks the active piece into the board and handles line clears or top-out. */
function lockPiece() {
  let toppedOut = false;
  pieceCells(currentPiece).forEach(([x, y]) => {
    const boardX = currentPiece.x + x;
    const boardY = currentPiece.y + y;
    if (boardY < 0) toppedOut = true;
    else board[boardY][boardX] = currentPiece.type;
  });
  playSound("lock", soundEnabled);

  const fullRows = [];
  for (let y = 0; y < rows; y += 1) {
    if (board[y].every(cell => cell !== "")) fullRows.push(y);
  }

  if (fullRows.length > 0) {
    triggerLineClear(fullRows, toppedOut);
    requestBoardDraw();
    return;
  }

  // A line clear rebuilds the cache itself, so only do it here otherwise.
  rebuildSettledCache();
  if (toppedOut) {
    endGame();
    return;
  }
  spawnPiece();
  updateHud();
  requestBoardDraw();
}

/** Plays the move sound respecting the cooldown throttle. */
function playMoveSound() {
  const now = performance.now();
  if (now - lastMoveSoundAt >= moveSoundCooldownMs) {
    lastMoveSoundAt = now;
    playSound("move", soundEnabled);
  }
}

/** Moves the active piece down one row, or locks it if blocked. */
function stepDown() {
  if (!currentPiece || gameOver || paused) return;
  if (!collides(currentPiece, currentPiece.x, currentPiece.y + 1)) {
    currentPiece.y += 1;
    dropElapsed = 0;
    requestBoardDraw();
  } else {
    lockPiece();
  }
}

/** Starts soft-drop repeat after stepping down once. */
function startSoftDropRepeat() {
  if (!running || paused || gameOver || !currentPiece) return;
  stepDown();
  const now = performance.now();
  softDropRepeat = { startedAt: now, lastRepeatAt: now };
  ensureLoopRunning();
}

/**
 * Attempts to shift the active piece horizontally.
 * @param {-1 | 1} direction
 * @returns {boolean}
 */
function moveHorizontal(direction) {
  if (!running || paused || gameOver || !currentPiece) return false;
  if (!collides(currentPiece, currentPiece.x + direction)) {
    currentPiece.x += direction;
    playMoveSound();
    requestBoardDraw();
    return true;
  }
  return false;
}

/**
 * Starts DAS/ARR horizontal repeat after moving once.
 * @param {-1 | 1} direction
 */
function startHorizontalRepeat(direction) {
  if (!running || paused || gameOver || !currentPiece) return;
  moveHorizontal(direction);
  const now = performance.now();
  repeatState = { direction, startedAt: now, lastRepeatAt: now };
  ensureLoopRunning();
}

/** Rotates the active piece clockwise using simple horizontal wall kicks. */
function rotatePiece() {
  if (!running || paused || gameOver || !currentPiece) return;
  const rotation = (currentPiece.rotation + 1) % 4;
  const wallKicks = [0, -1, 1, -2, 2];
  const kick = wallKicks.find(offset => !collides(currentPiece, currentPiece.x + offset, currentPiece.y, rotation));
  if (kick === undefined) return;
  currentPiece.x += kick;
  currentPiece.rotation = rotation;
  playSound("rotate", soundEnabled);
  requestBoardDraw();
}

/** Drops the active piece to the ghost landing row, awards points, and locks. */
function hardDrop() {
  if (!running || paused || gameOver || !currentPiece) return;
  let distance = 0;
  while (!collides(currentPiece, currentPiece.x, currentPiece.y + 1)) {
    currentPiece.y += 1;
    distance += 1;
  }
  score += distance * 2;
  updateHud();
  playSound("drop", soundEnabled);
  lockPiece();
}

/** Toggles pause state, or restarts if the game has ended. */
function togglePause() {
  if (gameOver) {
    startGame();
    return;
  }
  if (!running) return;
  stopAllRepeats();
  paused = !paused;
  dropElapsed = 0;
  updateControls();
  render();
  if (!paused) ensureLoopRunning();
}

/**
 * Main `requestAnimationFrame` callback driving repeats, clears, and gravity.
 * @param {number} timestamp
 */
function frame(timestamp) {
  if (!running || gameOver) {
    animationFrame = null;
    return;
  }

  let shouldDraw = boardDirty || nextDirty;

  if (!paused && !gameOver) {
    if (repeatState && currentPiece) {
      const heldFor = timestamp - repeatState.startedAt;
      if (heldFor >= dasDelayMs && timestamp - repeatState.lastRepeatAt >= arrIntervalMs) {
        repeatState.lastRepeatAt = timestamp;
        moveHorizontal(repeatState.direction);
        shouldDraw = shouldDraw || boardDirty;
      }
    }

    if (softDropRepeat && currentPiece) {
      const heldFor = timestamp - softDropRepeat.startedAt;
      if (heldFor >= dasDelayMs && timestamp - softDropRepeat.lastRepeatAt >= softDropIntervalMs) {
        softDropRepeat.lastRepeatAt = timestamp;
        stepDown();
        shouldDraw = shouldDraw || boardDirty;
      }
    }

    if (previousFrame) dropElapsed += timestamp - previousFrame;
    if (dropElapsed >= Math.max(110, 800 - (level - 1) * 55)) {
      dropElapsed = 0;
      stepDown();
      shouldDraw = shouldDraw || boardDirty || nextDirty;
    }
  }

  previousFrame = timestamp;
  if (shouldDraw) {
    render();
  }
  if (running && !gameOver && !paused) {
    animationFrame = window.requestAnimationFrame(frame);
  } else {
    animationFrame = null;
  }
}

/** Resets board/state, shows the screen, and begins the loop. */
function startGame() {
  if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
  animationFrame = null;
  stopAllRepeats();
  syncCanvasScale();
  board = emptyBoard();
  rebuildSettledCache();
  bag = [];
  currentPiece = null;
  nextPiece = createPiece(nextType());
  nextDirty = true;
  boardDirty = true;
  score = 0;
  lines = 0;
  level = 1;
  running = true;
  paused = false;
  gameOver = false;
  previousFrame = performance.now();
  dropElapsed = 0;
  updateHud();
  updateControls();
  spawnPiece();
  showScreen("tetris");
  if (!window.matchMedia("(pointer: coarse)").matches) {
    boardCanvas.focus({ preventScroll: true });
  }
  render();
  animationFrame = window.requestAnimationFrame(frame);
}

/** Stops the active game and cancels animation frames. */
function stop() {
  stopAllRepeats();
  running = false;
  paused = false;
  if (animationFrame !== null) {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
}

/**
 * Maps horizontal keyboard codes to movement directions.
 * @param {string} code
 * @returns {-1 | 0 | 1}
 */
function directionFromCode(code) {
  if (code === "ArrowLeft" || code === "KeyA") return -1;
  if (code === "ArrowRight" || code === "KeyD") return 1;
  return 0;
}

/**
 * Handles keyboard shortcuts for movement, rotation, drop, pause, and restart.
 * @param {KeyboardEvent} event
 */
function handleKeydown(event) {
  if (screen.hidden || !running) return;
  if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;

  const dir = directionFromCode(event.code);
  if (dir !== 0) {
    event.preventDefault();
    if (!event.repeat) {
      startHorizontalRepeat(dir);
    }
    return;
  }

  const action = keyActions[event.code];
  if (action) {
    event.preventDefault();
    if (!event.repeat || event.code === "ArrowDown" || event.code === "KeyS") {
      action();
    }
  } else if (event.code === "KeyP" || event.code === "Escape") {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (event.code === "KeyR") {
    event.preventDefault();
    if (!event.repeat) startGame();
  }
}

/**
 * Releases horizontal auto-repeat when a movement key is lifted.
 * @param {KeyboardEvent} event
 */
function handleKeyup(event) {
  const dir = directionFromCode(event.code);
  if (dir !== 0) {
    stopHorizontalRepeat(dir);
  }
}

/** Re-syncs canvas DPI scaling and redraws if visible. */
function handleResize() {
  syncCanvasScale();
  if (!screen.hidden) render();
}

/**
 * Wires Tetris UI controls, pointer/keyboard listeners, and game-switch hooks.
 * @param {{
 *   flashcards: { stop: () => void },
 *   memory: { stop: () => void },
 * }} controllers
 * @returns {{ startGame: () => void, stop: () => void }}
 */
export function initializeTetris({ flashcards, memory }) {
  syncCanvasScale();
  updateSoundButton();
  updateControls();
  render();

  document.querySelector("[data-tetris-game]").addEventListener("click", () => {
    if (state.busy) return;
    flashcards.stop();
    memory.stop();
    startGame();
  });
  toggleButton.addEventListener("click", togglePause);
  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem(soundStorageKey, soundEnabled ? "on" : "off");
    updateSoundButton();
  });
  actionButtons.forEach(button => {
    const action = button.dataset.tetrisAction;

    button.addEventListener("contextmenu", event => event.preventDefault());

    button.addEventListener("pointerdown", event => {
      if (button.disabled) return;
      event.preventDefault();
      if (button.setPointerCapture) {
        try {
          button.setPointerCapture(event.pointerId);
        } catch (_) {}
      }
      if (action === "left") {
        startHorizontalRepeat(-1);
      } else if (action === "right") {
        startHorizontalRepeat(1);
      } else if (action === "rotate") {
        rotatePiece();
      } else if (action === "down") {
        startSoftDropRepeat();
      } else if (action === "drop") {
        hardDrop();
      }
    });

    const releaseButton = event => {
      if (event && button.hasPointerCapture && button.hasPointerCapture(event.pointerId)) {
        try {
          button.releasePointerCapture(event.pointerId);
        } catch (_) {}
      }
      if (action === "left") stopHorizontalRepeat(-1);
      if (action === "right") stopHorizontalRepeat(1);
      if (action === "down") stopSoftDropRepeat();
    };

    button.addEventListener("pointerup", releaseButton);
    button.addEventListener("pointercancel", releaseButton);
  });
  boardCanvas.addEventListener("click", () => boardCanvas.focus({ preventScroll: true }));
  window.addEventListener("resize", handleResize);
  window.addEventListener("keydown", handleKeydown);
  window.addEventListener("keyup", handleKeyup);
  window.addEventListener("blur", () => stopAllRepeats());

  return { startGame, stop };
}
