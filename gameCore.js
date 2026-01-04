import { LEVELS, BLOCKED, TILE_KIND } from "./tiles.js";

const SIZE = 4;

export const DIR = {
  LEFT: "left",
  RIGHT: "right",
  UP: "up",
  DOWN: "down",
};

export function createNewGame(seedRandom = Math.random) {
  const state = {
    size: SIZE,
    grid: emptyGrid(SIZE),
    moves: 0,
    maxLevelIndex: 0,
    blockedCounts: Object.fromEntries(BLOCKED.map(b => [b.id, 0])),
    correctionUsed: false,
    seedRandom,
    stagnationMoves: 0,
    lastMaxLevelIndex: 0,
    lastMoveMergedPairs: 0,
    gameOver: false,
    win: false,
  };

  spawnTile(state);
  spawnTile(state);
  return state;
}

function emptyGrid(size) {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function getEmptyCells(grid) {
  const cells = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid.length; c++) {
      if (!grid[r][c]) cells.push([r, c]);
    }
  }
  return cells;
}

function placeRandomEmpty(state, tile) {
  const empties = getEmptyCells(state.grid);
  if (empties.length === 0) return false;
  const idx = Math.floor(state.seedRandom() * empties.length);
  const [r, c] = empties[idx];
  state.grid[r][c] = tile;
  return true;
}

function makeNormal(levelIndex) {
  return { kind: TILE_KIND.NORMAL, levelIndex };
}

function makeBlocked(blockedId) {
  return { kind: TILE_KIND.BLOCKED, blockedId };
}

function pickBlockedId(state) {
  const idx = Math.floor(state.seedRandom() * BLOCKED.length);
  return BLOCKED[idx].id;
}

function countTiles(state, predicate) {
  let n = 0;
  for (const row of state.grid) for (const t of row) if (t && predicate(t)) n++;
  return n;
}

function hasAny(state, predicate) {
  return countTiles(state, predicate) > 0;
}

function spawnTile(state) {
  if (state.gameOver || state.win) return false;

  const checks = countTiles(state, t => t.kind === TILE_KIND.NORMAL && t.levelIndex === 2);
  const hasAssessment = hasAny(state, t => t.kind === TILE_KIND.NORMAL && t.levelIndex === 4);
  if (checks >= 3 && !hasAssessment) {
    const placed = placeRandomEmpty(state, makeBlocked("formalism"));
    if (placed) state.blockedCounts["formalism"]++;
    return placed;
  }

  let pSignal = 0.80;
  let pMaterial = 0.15;
  let pBlocked = 0.05;

  if (state.stagnationMoves >= 10) {
    pBlocked = Math.min(0.25, pBlocked + 0.10);
    pSignal = Math.max(0.55, pSignal - 0.10);
  }

  const blockedOnField = countTiles(state, t => t.kind === TILE_KIND.BLOCKED);
  if (blockedOnField >= 3) {
    const add = Math.min(0.10, 0.03 * (blockedOnField - 2));
    pBlocked = Math.min(0.30, pBlocked + add);
    pSignal = Math.max(0.50, pSignal - add);
  }

  const analyticBoost = state.lastMoveMergedPairs >= 2;

  const sum = pSignal + pMaterial + pBlocked;
  pSignal /= sum; pMaterial /= sum; pBlocked /= sum;

  const roll = state.seedRandom();
  let tile;

  if (roll < pBlocked) {
    const bid = pickBlockedId(state);
    tile = makeBlocked(bid);
    state.blockedCounts[bid] = (state.blockedCounts[bid] ?? 0) + 1;
  } else if (roll < pBlocked + pMaterial) {
    tile = makeNormal(1);
  } else {
    tile = makeNormal(analyticBoost ? 1 : 0);
  }

  return placeRandomEmpty(state, tile);
}

function cloneGrid(grid) {
  return grid.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

function gridsEqual(a, b) {
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a.length; c++) {
      const x = a[r][c], y = b[r][c];
      if (!x && !y) continue;
      if (!x || !y) return false;
      if (x.kind !== y.kind) return false;
      if (x.kind === TILE_KIND.NORMAL && x.levelIndex !== y.levelIndex) return false;
      if (x.kind === TILE_KIND.BLOCKED && x.blockedId !== y.blockedId) return false;
    }
  }
  return true;
}

function compressLine(line) {
  const compact = line.filter(Boolean);
  while (compact.length < line.length) compact.push(null);
  return compact;
}

function mergeLine(line, state) {
  let mergedPairs = 0;
  const out = line.slice();
  const mergedThisMove = Array(line.length).fill(false);

  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i], b = out[i + 1];
    if (!a || !b) continue;

    if (a.kind === TILE_KIND.BLOCKED || b.kind === TILE_KIND.BLOCKED) continue;

    if (!mergedThisMove[i] && !mergedThisMove[i + 1] && a.levelIndex === b.levelIndex) {
      const nextLevel = Math.min(a.levelIndex + 1, LEVELS.length - 1);
      out[i] = { kind: TILE_KIND.NORMAL, levelIndex: nextLevel };
      out[i + 1] = null;
      mergedThisMove[i] = true;
      mergedPairs++;

      if (nextLevel === LEVELS.length - 1) state.win = true;
    }
  }

  return { line: compressLine(out), mergedPairs };
}

function getLine(state, index, dir) {
  const g = state.grid;
  const n = state.size;
  const line = [];
  for (let i = 0; i < n; i++) {
    if (dir === DIR.LEFT)  line.push(g[index][i]);
    if (dir === DIR.RIGHT) line.push(g[index][n - 1 - i]);
    if (dir === DIR.UP)    line.push(g[i][index]);
    if (dir === DIR.DOWN)  line.push(g[n - 1 - i][index]);
  }
  return line;
}

function setLine(state, index, dir, line) {
  const g = state.grid;
  const n = state.size;
  for (let i = 0; i < n; i++) {
    if (dir === DIR.LEFT)  g[index][i] = line[i];
    if (dir === DIR.RIGHT) g[index][n - 1 - i] = line[i];
    if (dir === DIR.UP)    g[i][index] = line[i];
    if (dir === DIR.DOWN)  g[n - 1 - i][index] = line[i];
  }
}

export function move(state, dir) {
  if (state.gameOver || state.win) return { changed: false };

  const before = cloneGrid(state.grid);

  let totalMergedPairs = 0;

  for (let idx = 0; idx < state.size; idx++) {
    let line = getLine(state, idx, dir);
    line = compressLine(line);
    const merged = mergeLine(line, state);
    totalMergedPairs += merged.mergedPairs;
    setLine(state, idx, dir, merged.line);
  }

  const changed = !gridsEqual(before, state.grid);
  if (!changed) return { changed: false };

  state.moves++;
  state.lastMoveMergedPairs = totalMergedPairs;

  const newMax = computeMaxLevelIndex(state);
  if (newMax > state.maxLevelIndex) state.maxLevelIndex = newMax;

  if (state.maxLevelIndex > state.lastMaxLevelIndex) {
    state.stagnationMoves = 0;
    state.lastMaxLevelIndex = state.maxLevelIndex;
  } else {
    state.stagnationMoves++;
  }

  spawnTile(state);
  state.gameOver = !hasMoves(state);
  return { changed: true, mergedPairs: totalMergedPairs };
}

function computeMaxLevelIndex(state) {
  let max = 0;
  for (const row of state.grid) {
    for (const t of row) {
      if (t && t.kind === TILE_KIND.NORMAL && t.levelIndex > max) max = t.levelIndex;
    }
  }
  return max;
}

function hasMoves(state) {
  if (getEmptyCells(state.grid).length > 0) return true;

  const n = state.size;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const t = state.grid[r][c];
      if (!t) continue;

      const neighbors = [[r+1,c],[r-1,c],[r,c+1],[r,c-1]];
      for (const [rr, cc] of neighbors) {
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const u = state.grid[rr][cc];
        if (!u) continue;
        if (t.kind === TILE_KIND.NORMAL && u.kind === TILE_KIND.NORMAL && t.levelIndex === u.levelIndex) return true;
      }
    }
  }
  return false;
}

export function canUseCorrection(state) {
  return !state.correctionUsed && state.maxLevelIndex >= 5;
}

export function useCorrection(state, position) {
  if (!canUseCorrection(state)) return false;
  const [r, c] = position;
  const t = state.grid[r]?.[c];
  if (!t || t.kind !== TILE_KIND.BLOCKED) return false;

  state.grid[r][c] = null;
  state.correctionUsed = true;
  return true;
}

