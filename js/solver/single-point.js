/**
 * L1: Single-point constraint resolution.
 * For each revealed number: all-mines or all-safe among covered unflagged neighbors.
 */

import { neighbors } from '../board.js';

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed
 * @param {Uint8Array} flagged 1 = known/deduced mine
 * @returns {{ mines: number[], safe: number[] }}
 */
export function singlePoint(width, height, adj, revealed, flagged) {
  const total = width * height;
  const mines = [];
  const safe = [];
  const mineSet = new Set();
  const safeSet = new Set();

  for (let i = 0; i < total; i++) {
    if (!revealed[i] || adj[i] === 0 || adj[i] === 9) continue;

    const unknown = [];
    let flagCount = 0;
    for (const j of neighbors(width, height, i)) {
      if (flagged[j]) {
        flagCount++;
      } else if (!revealed[j]) {
        unknown.push(j);
      }
    }

    const need = adj[i] - flagCount;
    if (need < 0 || need > unknown.length) continue;

    if (need === 0) {
      for (const j of unknown) {
        if (!safeSet.has(j) && !flagged[j]) {
          safeSet.add(j);
          safe.push(j);
        }
      }
    } else if (need === unknown.length) {
      for (const j of unknown) {
        if (!mineSet.has(j) && !flagged[j]) {
          mineSet.add(j);
          mines.push(j);
        }
      }
    }
  }

  return { mines, safe };
}
