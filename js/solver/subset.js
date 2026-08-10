/**
 * L2: Subset / pairwise constraint logic.
 * If A's unknown cells ⊆ B's, then B\A must contain exactly mB − mA mines.
 */

import { neighbors } from '../board.js';

/**
 * @typedef {{ cells: number[], need: number, key: string }} Constraint
 */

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
  /** @type {Constraint[]} */
  const list = [];

  for (let i = 0; i < total; i++) {
    if (!revealed[i] || adj[i] === 0 || adj[i] === 9) continue;

    const cells = [];
    let flagCount = 0;
    for (const j of neighbors(width, height, i)) {
      if (flagged[j]) flagCount++;
      else if (!revealed[j]) cells.push(j);
    }
    const need = adj[i] - flagCount;
    if (cells.length === 0) continue;
    if (need < 0 || need > cells.length) continue;

    cells.sort((a, b) => a - b);
    list.push({ cells, need, key: cells.join(',') });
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
  const constraints = buildConstraints(width, height, adj, revealed, flagged);
  const mineSet = new Set();
  const safeSet = new Set();

  const n = constraints.length;
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      const A = constraints[a];
      const B = constraints[b];
      if (A.cells.length > B.cells.length) continue;

      // A.cells ⊆ B.cells?
      let subset = true;
      let bi = 0;
      for (let ai = 0; ai < A.cells.length; ai++) {
        const v = A.cells[ai];
        while (bi < B.cells.length && B.cells[bi] < v) bi++;
        if (bi >= B.cells.length || B.cells[bi] !== v) {
          subset = false;
          break;
        }
      }
      if (!subset) continue;
      // Equal sets: only useful if need differs (inconsistency) — skip equal
      if (A.cells.length === B.cells.length) continue;

      const extra = [];
      const aSet = new Set(A.cells);
      for (const c of B.cells) {
        if (!aSet.has(c)) extra.push(c);
      }
      const extraNeed = B.need - A.need;
      if (extraNeed < 0 || extraNeed > extra.length) continue;

      if (extraNeed === 0) {
        for (const c of extra) safeSet.add(c);
      } else if (extraNeed === extra.length) {
        for (const c of extra) mineSet.add(c);
      }
    }
  }

  // Remove conflicts (prefer neither if conflict — rare)
  for (const m of mineSet) {
    if (safeSet.has(m)) {
      mineSet.delete(m);
      safeSet.delete(m);
    }
  }

  return {
    mines: [...mineSet],
    safe: [...safeSet],
  };
}
