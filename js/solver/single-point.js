/**
 * L1: Single-point constraint resolution.
 * For each revealed number: all-mines or all-safe among covered unflagged neighbors.
 */

import { getNeighborTable } from '../board.js';

const unknownBuf = new Int16Array(8);
let markBuf = new Uint8Array(512);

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
  if (markBuf.length < total) markBuf = new Uint8Array(total);
  else markBuf.fill(0, 0, total);

  const { offsets, indices } = getNeighborTable(width, height);
  const mines = [];
  const safe = [];

  for (let i = 0; i < total; i++) {
    if (!revealed[i] || adj[i] === 0 || adj[i] === 9) continue;

    let uLen = 0;
    let flagCount = 0;
    for (let k = offsets[i], end = offsets[i + 1]; k < end; k++) {
      const j = indices[k];
      if (flagged[j]) {
        flagCount++;
      } else if (!revealed[j]) {
        unknownBuf[uLen++] = j;
      }
    }

    const need = adj[i] - flagCount;
    if (need < 0 || need > uLen) continue;

    if (need === 0) {
      for (let u = 0; u < uLen; u++) {
        const j = unknownBuf[u];
        if ((markBuf[j] & 1) === 0 && !flagged[j]) {
          markBuf[j] |= 1;
          safe.push(j);
        }
      }
    } else if (need === uLen) {
      for (let u = 0; u < uLen; u++) {
        const j = unknownBuf[u];
        if ((markBuf[j] & 2) === 0 && !flagged[j]) {
          markBuf[j] |= 2;
          mines.push(j);
        }
      }
    }
  }

  return { mines, safe };
}
