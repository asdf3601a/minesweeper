/**
 * L2: Subset / pairwise constraint logic.
 * If A's unknown cells ⊆ B's, then B\A must contain exactly mB − mA mines.
 */

import { getNeighborTable } from '../board.js';

/**
 * @typedef {{ cells: number[], need: number }} Constraint
 */

const extraBuf = new Int16Array(8);
let markBuf = new Uint8Array(512);

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed
 * @param {Uint8Array} flagged
 * @returns {Constraint[]}
 */
export function buildConstraints(width, height, adj, revealed, flagged) {
  const total = width * height;
  const { offsets, indices } = getNeighborTable(width, height);
  /** @type {Constraint[]} */
  const list = [];

  for (let i = 0; i < total; i++) {
    if (!revealed[i] || adj[i] === 0 || adj[i] === 9) continue;

    const cells = [];
    let flagCount = 0;
    for (let k = offsets[i], end = offsets[i + 1]; k < end; k++) {
      const j = indices[k];
      if (flagged[j]) flagCount++;
      else if (!revealed[j]) cells.push(j);
    }
    const need = adj[i] - flagCount;
    if (cells.length === 0) continue;
    if (need < 0 || need > cells.length) continue;

    // getNeighborTable stores neighbors in strictly ascending order, so cells is already sorted.
    list.push({ cells, need });
  }
  return list;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed
 * @param {Uint8Array} flagged
 * @returns {{ mines: number[], safe: number[] }}
 */
export function subsetLogic(width, height, adj, revealed, flagged) {
  const total = width * height;
  if (markBuf.length < total) markBuf = new Uint8Array(total);
  else markBuf.fill(0, 0, total);

  const constraints = buildConstraints(width, height, adj, revealed, flagged);
  const n = constraints.length;

  for (let a = 0; a < n; a++) {
    const A = constraints[a];
    const aCells = A.cells;
    const aLen = aCells.length;
    const aMin = aCells[0];
    const aMax = aCells[aLen - 1];

    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      const B = constraints[b];
      const bCells = B.cells;
      const bLen = bCells.length;
      if (aLen >= bLen) continue;
      if (aMin < bCells[0] || aMax > bCells[bLen - 1]) continue;

      // Single-pass two-pointer check: A.cells ⊂ B.cells, collecting B \ A into extraBuf
      let ai = 0;
      let extraLen = 0;
      let subset = true;
      for (let bi = 0; bi < bLen; bi++) {
        const bv = bCells[bi];
        if (ai < aLen && aCells[ai] === bv) {
          ai++;
        } else if (ai < aLen && aCells[ai] < bv) {
          subset = false;
          break;
        } else {
          extraBuf[extraLen++] = bv;
        }
      }
      if (!subset || ai !== aLen) continue;

      const extraNeed = B.need - A.need;
      if (extraNeed < 0 || extraNeed > extraLen) continue;

      if (extraNeed === 0) {
        for (let e = 0; e < extraLen; e++) markBuf[extraBuf[e]] |= 1;
      } else if (extraNeed === extraLen) {
        for (let e = 0; e < extraLen; e++) markBuf[extraBuf[e]] |= 2;
      }
    }
  }

  const mines = [];
  const safe = [];
  for (let i = 0; i < total; i++) {
    const m = markBuf[i];
    // Skip conflicts (m === 3) to match original conflict removal
    if (m === 2) mines.push(i);
    else if (m === 1) safe.push(i);
  }

  return { mines, safe };
}
