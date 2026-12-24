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

/** @type {Map<string, { offsets: Int32Array, indices: Int16Array }>} */
const neighborCache = new Map();

/**
 * Cached flat adjacency table for a board of size width × height.
 * Neighbors of cell i are stored in indices[offsets[i] .. offsets[i + 1] - 1]
 * in strictly ascending index order.
 * @param {number} width
 * @param {number} height
 * @returns {{ offsets: Int32Array, indices: Int16Array }}
 */
export function getNeighborTable(width, height) {
  const key = `${width}x${height}`;
  let table = neighborCache.get(key);
  if (table) return table;

  const total = width * height;
  const offsets = new Int32Array(total + 1);
  const tmp = [];
  for (let i = 0; i < total; i++) {
    offsets[i] = tmp.length;
    const r = (i / width) | 0;
    const c = i % width;
    for (let dr = -1; dr <= 1; dr++) {
      const nr = r + dr;
      if (nr < 0 || nr >= height) continue;
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        if (nc >= 0 && nc < width) {
          tmp.push(nr * width + nc);
        }
      }
    }
  }
  offsets[total] = tmp.length;
  table = { offsets, indices: Int16Array.from(tmp) };
  neighborCache.set(key, table);
  return table;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} index
 * @returns {number[]}
 */
export function neighbors(width, height, index) {
  const { offsets, indices } = getNeighborTable(width, height);
  const start = offsets[index];
  const end = offsets[index + 1];
  const out = new Array(end - start);
  for (let k = start; k < end; k++) out[k - start] = indices[k];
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
  const { offsets, indices } = getNeighborTable(width, height);
  const zone = new Set([startIndex]);
  for (let k = offsets[startIndex], end = offsets[startIndex + 1]; k < end; k++) {
    zone.add(indices[k]);
  }
  return zone;
}

/**
 * Place mines randomly, avoiding excluded indices.
 * @param {number} width
 * @param {number} height
 * @param {number} mineCount
 * @param {Set<number>} excluded
 * @param {() => number} [rng] returns [0,1)
 * @param {Uint8Array} [outMineMap] optional reusable buffer of length width * height
 * @param {Int16Array} [candidatesBuf] optional reusable buffer of length width * height
 * @returns {Uint8Array} 1 = mine
 */
export function placeMines(width, height, mineCount, excluded, rng = Math.random, outMineMap, candidatesBuf) {
  const total = width * height;
  const candidates = candidatesBuf && candidatesBuf.length >= total ? candidatesBuf : new Int16Array(total);
  let len = 0;
  for (let i = 0; i < total; i++) {
    if (!excluded.has(i)) candidates[len++] = i;
  }
  if (mineCount > len) {
    throw new Error(`Cannot place ${mineCount} mines in ${len} cells`);
  }
  // Fisher–Yates shuffle (exact order preserved for deterministic seed reproducibility)
  for (let i = len - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const t = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = t;
  }
  const mineMap = outMineMap && outMineMap.length === total ? outMineMap : new Uint8Array(total);
  if (outMineMap) mineMap.fill(0);
  for (let i = 0; i < mineCount; i++) {
    mineMap[candidates[i]] = 1;
  }
  return mineMap;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} mineMap
 * @param {Uint8Array} [outAdj] optional reusable buffer of length width * height
 * @returns {Uint8Array}
 */
export function computeAdj(width, height, mineMap, outAdj) {
  const total = width * height;
  const adj = outAdj && outAdj.length === total ? outAdj : new Uint8Array(total);
  const { offsets, indices } = getNeighborTable(width, height);
  for (let i = 0; i < total; i++) {
    if (mineMap[i]) {
      adj[i] = 9; // sentinel for mine cell
      continue;
    }
    let n = 0;
    for (let k = offsets[i], end = offsets[i + 1]; k < end; k++) {
      if (mineMap[indices[k]]) n++;
    }
    adj[i] = n;
  }
  return adj;
}

/**
 * Flood-fill open from start (must be safe). Mutates revealed and returns count of newly revealed cells.
 * Avoids allocating an opened[] array in hot solver loops.
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed 0/1
 * @param {number} startIndex
 * @param {Uint8Array} [flagged] cells protected by player flags
 * @param {Int16Array} [stackBuf] optional reusable stack buffer
 * @returns {number} number of newly revealed cells
 */
export function floodRevealCount(width, height, adj, revealed, startIndex, flagged, stackBuf) {
  if (revealed[startIndex] || adj[startIndex] === 9) return 0;
  const total = width * height;
  const { offsets, indices } = getNeighborTable(width, height);
  const stack = stackBuf && stackBuf.length >= total ? stackBuf : new Int16Array(total);
  let top = 0;
  let opened = 0;
  stack[top++] = startIndex;
  while (top > 0) {
    const i = stack[--top];
    if (revealed[i] || flagged?.[i]) continue;
    revealed[i] = 1;
    opened++;
    if (adj[i] === 0) {
      for (let k = offsets[i], end = offsets[i + 1]; k < end; k++) {
        const j = indices[k];
        if (!revealed[j] && adj[j] !== 9) stack[top++] = j;
      }
    }
  }
  return opened;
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
  const { offsets, indices } = getNeighborTable(width, height);
  const stack = [startIndex];
  while (stack.length) {
    const i = stack.pop();
    if (revealed[i] || flagged?.[i]) continue;
    revealed[i] = 1;
    opened.push(i);
    if (adj[i] === 0) {
      for (let k = offsets[i], end = offsets[i + 1]; k < end; k++) {
        const j = indices[k];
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
