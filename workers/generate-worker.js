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
const DEFAULT_MAX_MS = 3000;

/** @type {Map<number, { mineMap: Uint8Array, adj: Uint8Array, candidates: Int16Array, revealed: Uint8Array, flagged: Uint8Array, stack: Int16Array }>} */
const bufferCache = new Map();

function getBuffers(total) {
  let b = bufferCache.get(total);
  if (!b) {
    b = {
      mineMap: new Uint8Array(total),
      adj: new Uint8Array(total),
      candidates: new Int16Array(total),
      revealed: new Uint8Array(total),
      flagged: new Uint8Array(total),
      stack: new Int16Array(total),
    };
    bufferCache.set(total, b);
  }
  return b;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {MessageEvent} ev
 */
self.onmessage = (ev) => {
  const msg = ev.data;
  if (msg.type === 'warmup') {
    self.postMessage({ type: 'ready' });
    return;
  }
  if (msg.type !== 'generate') return;

  const {
    id,
    width,
    height,
    mines,
    startIndex,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    maxMs = DEFAULT_MAX_MS,
    seed,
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

  const rng = typeof seed === 'number' ? mulberry32(seed) : Math.random;
  const buffers = getBuffers(total);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1 && performance.now() - t0 >= maxMs) {
      self.postMessage({
        type: 'result',
        id,
        result: {
          ok: false,
          error: 'timeout',
          attempts: attempt - 1,
          ms: Math.round(performance.now() - t0),
        },
      });
      return;
    }

    if (attempt % 25 === 0) {
      self.postMessage({ type: 'progress', id, attempts: attempt });
    }

    try {
      const mineMap = placeMines(width, height, mines, excluded, rng, buffers.mineMap, buffers.candidates);
      const adj = computeAdj(width, height, mineMap, buffers.adj);
      if (isFullySolvable(width, height, mineMap, adj, mines, startIndex, buffers)) {
        const outMine = mineMap.slice();
        const outAdj = adj.slice();
        self.postMessage(
          {
            type: 'result',
            id,
            result: {
              ok: true,
              mineMap: outMine,
              adj: outAdj,
              attempts: attempt,
              ms: Math.round(performance.now() - t0),
            },
          },
          [outMine.buffer, outAdj.buffer],
        );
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
      ms: Math.round(performance.now() - t0),
    },
  });
};
