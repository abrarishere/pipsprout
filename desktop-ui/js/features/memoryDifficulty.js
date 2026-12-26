const maxBoardSide = 7;

export function getMemoryDifficulty(level) {
  if (!Number.isSafeInteger(level) || level < 1) {
    throw new Error("The memory level is invalid.");
  }

  const side = Math.min(3 + Math.floor((level - 1) / 3), maxBoardSide);
  return { side, targetCount: Math.min(level + 2, side * side), previewMs: Math.max(950, 1400 - Math.floor((level - 1) / 2) * 80) };
}
