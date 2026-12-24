/**
 * Board data structures and pure helpers for Minesweeper.
 * Flat index: r * width + c
 */

export const DIFFICULTIES = {
  beginner: { id: 'beginner', width: 9, height: 9, mines: 10 },
  intermediate: { id: 'intermediate', width: 16, height: 16, mines: 40 },
  expert: { id: 'expert', width: 30, height: 16, mines: 99 },
};

/** @typedef {{ width: number, height: number, mines: number }} BoardConfig */

/**
 * @param {number} width
 * @param {number} height
 * @param {number} index
 */
export function inBounds(width, height, index) {
  return index >= 0 && index < width * height;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} index
 * @returns {number[]}
 */
export function neighbors(width, height, index) {
  const r = (index / width) | 0;
  const c = index % width;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < height && nc >= 0 && nc < width) {
        out.push(nr * width + nc);
      }
    }
  }
  return out;
}

/**
 * First-click safe zone: the cell and its 8 neighbors.
 * @param {number} width
 * @param {number} height
 * @param {number} startIndex
 * @returns {Set<number>}
 */
export function safeZone(width, height, startIndex) {
  const zone = new Set([startIndex]);
  for (const n of neighbors(width, height, startIndex)) zone.add(n);
  return zone;
}

/**
 * Place mines randomly, avoiding excluded indices.
 * @param {number} width
 * @param {number} height
 * @param {number} mineCount
 * @param {Set<number>} excluded
 * @param {() => number} [rng] returns [0,1)
 * @returns {Uint8Array} 1 = mine
 */
export function placeMines(width, height, mineCount, excluded, rng = Math.random) {
  const total = width * height;
  const candidates = [];
  for (let i = 0; i < total; i++) {
    if (!excluded.has(i)) candidates.push(i);
  }
  if (mineCount > candidates.length) {
    throw new Error(`Cannot place ${mineCount} mines in ${candidates.length} cells`);
  }
  // Fisher–Yates partial shuffle
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const t = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = t;
  }
  const mineMap = new Uint8Array(total);
  for (let i = 0; i < mineCount; i++) {
    mineMap[candidates[i]] = 1;
  }
  return mineMap;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} mineMap
 * @returns {Uint8Array}
 */
export function computeAdj(width, height, mineMap) {
  const total = width * height;
  const adj = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (mineMap[i]) {
      adj[i] = 9; // sentinel for mine cell
      continue;
    }
    let n = 0;
    for (const j of neighbors(width, height, i)) {
      if (mineMap[j]) n++;
    }
    adj[i] = n;
  }
  return adj;
}

/**
 * Flood-fill open from start (must be safe). Mutates revealed.
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed 0/1
 * @param {number} startIndex
 * @param {Uint8Array} [flagged] cells protected by player flags
 * @returns {number[]} newly revealed indices
 */
export function floodReveal(width, height, adj, revealed, startIndex, flagged) {
  const opened = [];
  if (revealed[startIndex] || adj[startIndex] === 9) return opened;
  const stack = [startIndex];
  while (stack.length) {
    const i = stack.pop();
    if (revealed[i] || flagged?.[i]) continue;
    revealed[i] = 1;
    opened.push(i);
    if (adj[i] === 0) {
      for (const j of neighbors(width, height, i)) {
        if (!revealed[j] && adj[j] !== 9) stack.push(j);
      }
    }
  }
  return opened;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} mineMap
 * @param {Uint8Array} revealed
 * @returns {boolean}
 */
export function isWon(width, height, mineMap, revealed) {
  const total = width * height;
  for (let i = 0; i < total; i++) {
    if (!mineMap[i] && !revealed[i]) return false;
  }
  return true;
}

/**
 * Count remaining mines (total mines - flags). Flags on non-mines still count toward display.
 * @param {number} mineCount
 * @param {Uint8Array} flagged
 */
export function minesRemaining(mineCount, flagged) {
  let f = 0;
  for (let i = 0; i < flagged.length; i++) if (flagged[i]) f++;
  return mineCount - f;
}
