/**
 * Web Worker: random mine placement + full logic solvability check.
 */

import {
  placeMines,
  computeAdj,
  safeZone,
} from '../js/board.js';
import { isFullySolvable } from '../js/solver/index.js';

const DEFAULT_MAX_ATTEMPTS = 400;

/**
 * @param {MessageEvent} ev
 */
self.onmessage = (ev) => {
  const msg = ev.data;
  if (msg.type !== 'generate') return;

  const {
    id,
    width,
    height,
    mines,
    startIndex,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
  } = msg;

  const t0 = performance.now();
  const excluded = safeZone(width, height, startIndex);
  const total = width * height;

  if (mines > total - excluded.size) {
    self.postMessage({
      type: 'result',
      id,
      result: {
        ok: false,
        error: 'mine_count_too_high',
        attempts: 0,
      },
    });
    return;
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt % 25 === 0) {
      self.postMessage({ type: 'progress', id, attempts: attempt });
    }

    try {
      const mineMap = placeMines(width, height, mines, excluded);
      const adj = computeAdj(width, height, mineMap);
      if (isFullySolvable(width, height, mineMap, adj, mines, startIndex)) {
        self.postMessage({
          type: 'result',
          id,
          result: {
            ok: true,
            mineMap: Array.from(mineMap),
            adj: Array.from(adj),
            attempts: attempt,
            ms: Math.round(performance.now() - t0),
          },
        });
        return;
      }
    } catch (e) {
      self.postMessage({
        type: 'result',
        id,
        result: {
          ok: false,
          error: String(e?.message || e),
          attempts: attempt,
        },
      });
      return;
    }
  }

  self.postMessage({
    type: 'result',
    id,
    result: {
      ok: false,
      error: 'max_attempts',
      attempts: maxAttempts,
    },
  });
};
