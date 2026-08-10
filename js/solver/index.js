/**
 * Full logic solver: L1 single-point → L2 subset → L3 CSP.
 * Used for no-guess board verification (no probabilistic guessing).
 */

import { floodReveal, isWon } from '../board.js';
import { singlePoint } from './single-point.js';
import { subsetLogic } from './subset.js';
import { cspForce } from './csp.js';

/**
 * Apply forced mines/safe cells into solver state.
 * @returns {boolean} whether anything changed
 */
function applyDeductions(width, height, adj, revealed, flagged, mines, safe) {
  let changed = false;
  for (const i of mines) {
    if (!flagged[i] && !revealed[i]) {
      flagged[i] = 1;
      changed = true;
    }
  }
  for (const i of safe) {
    if (!revealed[i] && !flagged[i]) {
      const opened = floodReveal(width, height, adj, revealed, i);
      if (opened.length) changed = true;
    }
  }
  return changed;
}

/**
 * One full pass of L1+L2+L3 until fixed point of a single "wave".
 * @returns {{ progress: boolean, tooHard: boolean }}
 */
export function solveStep(width, height, adj, revealed, flagged, totalMines) {
  let progress = false;
  let tooHard = false;

  // Repeat L1 until stuck
  for (;;) {
    const sp = singlePoint(width, height, adj, revealed, flagged);
    if (sp.mines.length === 0 && sp.safe.length === 0) break;
    if (applyDeductions(width, height, adj, revealed, flagged, sp.mines, sp.safe)) {
      progress = true;
    } else break;
  }

  // L2
  {
    const sub = subsetLogic(width, height, adj, revealed, flagged);
    if (sub.mines.length || sub.safe.length) {
      if (applyDeductions(width, height, adj, revealed, flagged, sub.mines, sub.safe)) {
        progress = true;
      }
    }
  }

  // L1 again after subset
  for (;;) {
    const sp = singlePoint(width, height, adj, revealed, flagged);
    if (sp.mines.length === 0 && sp.safe.length === 0) break;
    if (applyDeductions(width, height, adj, revealed, flagged, sp.mines, sp.safe)) {
      progress = true;
    } else break;
  }

  // L3 CSP only if still stuck this wave — caller loops
  if (!progress) {
    const csp = cspForce(width, height, adj, revealed, flagged, totalMines);
    tooHard = csp.tooHard;
    if (csp.mines.length || csp.safe.length) {
      if (applyDeductions(width, height, adj, revealed, flagged, csp.mines, csp.safe)) {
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
 * @returns {boolean}
 */
export function isFullySolvable(width, height, mineMap, adj, mineCount, startIndex) {
  if (mineMap[startIndex]) return false;

  const total = width * height;
  const revealed = new Uint8Array(total);
  const flagged = new Uint8Array(total);

  floodReveal(width, height, adj, revealed, startIndex);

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
