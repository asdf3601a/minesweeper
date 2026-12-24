/**
 * Full logic solver: L1 single-point → L2 subset → L3 CSP.
 * Used for no-guess board verification (no probabilistic guessing).
 */

import { floodRevealCount, isWon } from '../board.js';
import { singlePoint } from './single-point.js';
import { subsetLogic } from './subset.js';
import { cspForce } from './csp.js';

/**
 * Apply forced mines/safe cells into solver state.
 * @returns {boolean} whether anything changed
 */
function applyDeductions(width, height, adj, revealed, flagged, mines, safe, stackBuf) {
  let changed = false;
  for (let k = 0; k < mines.length; k++) {
    const i = mines[k];
    if (!flagged[i] && !revealed[i]) {
      flagged[i] = 1;
      changed = true;
    }
  }
  for (let k = 0; k < safe.length; k++) {
    const i = safe[k];
    if (!revealed[i] && !flagged[i]) {
      if (floodRevealCount(width, height, adj, revealed, i, undefined, stackBuf) > 0) {
        changed = true;
      }
    }
  }
  return changed;
}

/**
 * One full pass of L1+L2+L3 until fixed point of a single "wave".
 * @returns {{ progress: boolean, tooHard: boolean }}
 */
export function solveStep(width, height, adj, revealed, flagged, totalMines, stackBuf) {
  let progress = false;
  let tooHard = false;

  // Repeat L1 until stuck
  for (;;) {
    const sp = singlePoint(width, height, adj, revealed, flagged);
    if (sp.mines.length === 0 && sp.safe.length === 0) break;
    if (applyDeductions(width, height, adj, revealed, flagged, sp.mines, sp.safe, stackBuf)) {
      progress = true;
    } else break;
  }

  // L2
  {
    const sub = subsetLogic(width, height, adj, revealed, flagged);
    if (sub.mines.length || sub.safe.length) {
      if (applyDeductions(width, height, adj, revealed, flagged, sub.mines, sub.safe, stackBuf)) {
        progress = true;
      }
    }
  }

  // L1 again after subset
  for (;;) {
    const sp = singlePoint(width, height, adj, revealed, flagged);
    if (sp.mines.length === 0 && sp.safe.length === 0) break;
    if (applyDeductions(width, height, adj, revealed, flagged, sp.mines, sp.safe, stackBuf)) {
      progress = true;
    } else break;
  }

  // L3 CSP only if still stuck this wave — caller loops
  if (!progress) {
    const csp = cspForce(width, height, adj, revealed, flagged, totalMines);
    tooHard = csp.tooHard;
    if (csp.mines.length || csp.safe.length) {
      if (applyDeductions(width, height, adj, revealed, flagged, csp.mines, csp.safe, stackBuf)) {
        progress = true;
      }
    }
  }

  return { progress, tooHard };
}

/**
 * Determine if the board is fully solvable by pure logic from startIndex.
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} mineMap
 * @param {Uint8Array} adj
 * @param {number} mineCount
 * @param {number} startIndex
 * @param {{ revealed: Uint8Array, flagged: Uint8Array, stack: Int16Array }} [buffers]
 * @returns {boolean}
 */
export function isFullySolvable(width, height, mineMap, adj, mineCount, startIndex, buffers) {
  if (mineMap[startIndex]) return false;

  const total = width * height;
  const revealed = buffers?.revealed?.length === total ? buffers.revealed : new Uint8Array(total);
  const flagged = buffers?.flagged?.length === total ? buffers.flagged : new Uint8Array(total);
  const stackBuf = buffers?.stack?.length >= total ? buffers.stack : new Int16Array(total);
  if (buffers?.revealed) revealed.fill(0);
  if (buffers?.flagged) flagged.fill(0);

  floodRevealCount(width, height, adj, revealed, startIndex, undefined, stackBuf);

  // Safety: never flag or open actual mistakes — solver only uses adj numbers on revealed cells
  // If we flag a non-mine or open a mine, board is inconsistent (generation bug)
  let guard = 0;
  const maxIter = total * 4 + 50;

  while (guard++ < maxIter) {
    if (isWon(width, height, mineMap, revealed)) return true;

    const { progress, tooHard } = solveStep(
      width,
      height,
      adj,
      revealed,
      flagged,
      mineCount,
      stackBuf,
    );

    // Validate deductions against truth (solver must be sound)
    for (let i = 0; i < total; i++) {
      if (flagged[i] && !mineMap[i]) return false; // wrong flag
      if (revealed[i] && mineMap[i]) return false; // opened mine
    }

    if (!progress) {
      // Stuck without full clear → needs guess
      if (tooHard) return false;
      return false;
    }
  }

  return isWon(width, height, mineMap, revealed);
}

/**
 * Get forced moves for hint / debug from a player-visible state.
 * Note: uses only revealed numbers and flags — does not look at mineMap.
 * @returns {{ mines: number[], safe: number[] }}
 */
export function getLogicalMoves(width, height, adj, revealed, flagged, totalMines) {
  const sp = singlePoint(width, height, adj, revealed, flagged);
  if (sp.mines.length || sp.safe.length) return sp;

  const sub = subsetLogic(width, height, adj, revealed, flagged);
  if (sub.mines.length || sub.safe.length) return sub;

  const csp = cspForce(width, height, adj, revealed, flagged, totalMines);
  return { mines: csp.mines, safe: csp.safe };
}

export { singlePoint, subsetLogic, cspForce };
