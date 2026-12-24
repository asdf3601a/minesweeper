/**
 * L3: Boundary CSP enumeration on connected components.
 * Forces cells that are mine (or safe) in every valid configuration.
 * Incorporates global remaining mine count vs interior cells.
 */

import { buildConstraints } from './subset.js';

const MAX_COMPONENT = 22;

/**
 * @typedef {{
 *   cells: number[],
 *   hasCount: Uint8Array,
 *   andMask: Int32Array,
 *   orMask: Int32Array,
 *   countOptions: number[],
 * }} ComponentSummary
 */

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} adj
 * @param {Uint8Array} revealed
 * @param {Uint8Array} flagged
 * @param {number} totalMines
 * @returns {{ mines: number[], safe: number[], tooHard: boolean }}
 */
export function cspForce(width, height, adj, revealed, flagged, totalMines) {
  const constraints = buildConstraints(width, height, adj, revealed, flagged);
  if (constraints.length === 0) {
    return { ...forceByGlobalOnly(width, height, revealed, flagged, totalMines), tooHard: false };
  }

  const total = width * height;
  const isBoundary = new Uint8Array(total);
  const boundary = [];
  for (let i = 0; i < constraints.length; i++) {
    const cells = constraints[i].cells;
    for (let j = 0; j < cells.length; j++) {
      const cell = cells[j];
      if (!isBoundary[cell]) {
        isBoundary[cell] = 1;
        boundary.push(cell);
      }
    }
  }
  boundary.sort((a, b) => a - b);

  const { comps: components, compOfCell } = connectedComponents(boundary, constraints, total);

  let flaggedCount = 0;
  let interior = 0;
  for (let i = 0; i < total; i++) {
    if (flagged[i]) flaggedCount++;
    else if (!revealed[i] && !isBoundary[i]) interior++;
  }
  const remainingMines = totalMines - flaggedCount;

  // Group constraints directly by component id (each constraint lies in a single component)
  /** @type {{ cells: number[], need: number }[][]} */
  const compConstraints = Array.from({ length: components.length }, () => []);
  for (let i = 0; i < constraints.length; i++) {
    const c = constraints[i];
    const cid = compOfCell[c.cells[0]];
    if (cid >= 0) compConstraints[cid].push(c);
  }

  /** @type {ComponentSummary[]} */
  const componentResults = [];
  let tooHard = false;

  for (let cid = 0; cid < components.length; cid++) {
    const comp = components[cid];
    if (comp.length > MAX_COMPONENT) {
      tooHard = true;
      continue;
    }
    const summary = enumerateComponentMasks(comp, compConstraints[cid]);
    if (summary.countOptions.length === 0) continue;
    componentResults.push(summary);
  }

  const mineSet = new Set();
  const safeSet = new Set();

  /**
   * @param {ComponentSummary[]} results
   * @param {Uint8Array[] | null} allowedCounts
   */
  function forceFromSummaries(results, allowedCounts) {
    mineSet.clear();
    safeSet.clear();
    for (let r = 0; r < results.length; r++) {
      const { cells, andMask, orMask, countOptions } = results[r];
      const allowed = allowedCounts ? allowedCounts[r] : null;
      const k = cells.length;
      const fullMask = (1 << k) - 1;
      let combinedAnd = fullMask;
      let combinedOr = 0;
      let any = false;
      for (let idx = 0; idx < countOptions.length; idx++) {
        const m = countOptions[idx];
        if (allowed && !allowed[m]) continue;
        combinedAnd &= andMask[m];
        combinedOr |= orMask[m];
        any = true;
      }
      if (!any) continue;
      for (let i = 0; i < k; i++) {
        const bit = 1 << i;
        if (combinedAnd & bit) mineSet.add(cells[i]);
        if ((combinedOr & bit) === 0) safeSet.add(cells[i]);
      }
    }
  }

  forceFromSummaries(componentResults, null);

  // Partial enumeration cannot account for the mines in skipped components.
  if (componentResults.length === components.length && components.length <= 8) {
    const allowed = filterAllowedCountsByGlobalMines(componentResults, remainingMines, interior);
    if (allowed) forceFromSummaries(componentResults, allowed);
  }

  const globalOnly = forceByGlobalOnly(width, height, revealed, flagged, totalMines);
  for (const m of globalOnly.mines) mineSet.add(m);
  for (const s of globalOnly.safe) safeSet.add(s);

  for (const m of [...mineSet]) {
    if (safeSet.has(m)) {
      mineSet.delete(m);
      safeSet.delete(m);
    }
  }

  return {
    mines: [...mineSet],
    safe: [...safeSet],
    tooHard,
  };
}

function forceByGlobalOnly(width, height, revealed, flagged, totalMines) {
  const total = width * height;
  let flaggedCount = 0;
  const unknown = [];
  for (let i = 0; i < total; i++) {
    if (flagged[i]) flaggedCount++;
    else if (!revealed[i]) unknown.push(i);
  }
  const remaining = totalMines - flaggedCount;
  if (unknown.length === 0) return { mines: [], safe: [] };
  if (remaining === 0) return { mines: [], safe: unknown };
  if (remaining === unknown.length) return { mines: unknown, safe: [] };
  return { mines: [], safe: [] };
}

/**
 * @param {number[]} boundary
 * @param {{ cells: number[] }[]} constraints
 * @param {number} total
 * @returns {{ comps: number[][], compOfCell: Int32Array }}
 */
function connectedComponents(boundary, constraints, total) {
  /** @type {Map<number, number[]>} */
  const adjList = new Map();
  for (let i = 0; i < boundary.length; i++) adjList.set(boundary[i], []);

  for (let ci = 0; ci < constraints.length; ci++) {
    const cells = constraints[ci].cells;
    if (cells.length < 2) continue;
    // Star edges from cells[0] connect the same component with O(k) edges instead of O(k^2)
    const root = cells[0];
    const rootAdj = adjList.get(root);
    for (let i = 1; i < cells.length; i++) {
      const v = cells[i];
      rootAdj.push(v);
      adjList.get(v).push(root);
    }
  }

  const compOfCell = new Int32Array(total).fill(-1);
  const comps = [];
  const stack = [];
  for (let i = 0; i < boundary.length; i++) {
    const start = boundary[i];
    if (compOfCell[start] !== -1) continue;
    const cid = comps.length;
    const comp = [];
    compOfCell[start] = cid;
    stack.push(start);
    while (stack.length) {
      const u = stack.pop();
      comp.push(u);
      const nexts = adjList.get(u);
      for (let j = 0; j < nexts.length; j++) {
        const v = nexts[j];
        if (compOfCell[v] === -1) {
          compOfCell[v] = cid;
          stack.push(v);
        }
      }
    }
    comp.sort((a, b) => a - b);
    comps.push(comp);
  }
  return { comps, compOfCell };
}

/**
 * Enumerate all valid mine assignments for a connected component of size n <= 22,
 * accumulating per-mine-count AND/OR bitmasks directly instead of storing every solution.
 * @param {number[]} cells
 * @param {{ cells: number[], need: number }[]} constraints
 * @returns {ComponentSummary}
 */
function enumerateComponentMasks(cells, constraints) {
  const n = cells.length;
  const fullMask = (1 << n) - 1;
  const hasCount = new Uint8Array(n + 1);
  const andMask = new Int32Array(n + 1).fill(fullMask);
  const orMask = new Int32Array(n + 1);

  if (n === 0) {
    hasCount[0] = 1;
    return { cells, hasCount, andMask, orMask, countOptions: [0] };
  }

  /** @type {Map<number, number>} */
  const indexOf = new Map();
  for (let i = 0; i < n; i++) indexOf.set(cells[i], i);

  const m = constraints.length;
  const cNeed = new Int8Array(m);
  const cRem = new Int8Array(m);
  const cPlaced = new Int8Array(m);
  /** @type {number[][]} */
  const constraintsAt = Array.from({ length: n }, () => []);
  let validCount = 0;

  for (let i = 0; i < m; i++) {
    const c = constraints[i];
    const localIdx = [];
    let ok = true;
    for (let j = 0; j < c.cells.length; j++) {
      const idx = indexOf.get(c.cells[j]);
      if (idx === undefined) {
        ok = false;
        break;
      }
      localIdx.push(idx);
    }
    if (!ok) continue;
    const cid = validCount++;
    cNeed[cid] = c.need;
    cRem[cid] = localIdx.length;
    cPlaced[cid] = 0;
    for (let j = 0; j < localIdx.length; j++) {
      constraintsAt[localIdx[j]].push(cid);
    }
  }

  function dfs(pos, bits, mines) {
    if (pos === n) {
      hasCount[mines] = 1;
      andMask[mines] &= bits;
      orMask[mines] |= bits;
      return;
    }
    const list = constraintsAt[pos];
    const len = list.length;

    // Try 0 (safe)
    let ok0 = true;
    for (let j = 0; j < len; j++) {
      const cid = list[j];
      const rem = --cRem[cid];
      if (cPlaced[cid] + rem < cNeed[cid]) ok0 = false;
    }
    if (ok0) dfs(pos + 1, bits, mines);

    // Try 1 (mine) — cRem is already decremented by 1
    let ok1 = true;
    for (let j = 0; j < len; j++) {
      const cid = list[j];
      const placed = ++cPlaced[cid];
      if (placed > cNeed[cid] || placed + cRem[cid] < cNeed[cid]) ok1 = false;
    }
    if (ok1) dfs(pos + 1, bits | (1 << pos), mines + 1);

    // Restore state
    for (let j = 0; j < len; j++) {
      const cid = list[j];
      cPlaced[cid]--;
      cRem[cid]++;
    }
  }

  dfs(0, 0, 0);

  const countOptions = [];
  for (let k = 0; k <= n; k++) {
    if (hasCount[k]) countOptions.push(k);
  }
  return { cells, hasCount, andMask, orMask, countOptions };
}

/**
 * Determine which per-component mine counts participate in at least one globally valid assignment.
 * @param {ComponentSummary[]} componentResults
 * @param {number} remainingMines
 * @param {number} interior
 * @returns {Uint8Array[] | null}
 */
function filterAllowedCountsByGlobalMines(componentResults, remainingMines, interior) {
  const m = componentResults.length;
  if (m === 0) return null;

  const allowed = componentResults.map((cr) => new Uint8Array(cr.cells.length + 1));
  const path = new Int8Array(m);
  let foundAny = false;

  function rec(idx, sum) {
    if (idx === m) {
      const interiorMines = remainingMines - sum;
      if (interiorMines >= 0 && interiorMines <= interior) {
        foundAny = true;
        for (let i = 0; i < m; i++) allowed[i][path[i]] = 1;
      }
      return;
    }
    const opts = componentResults[idx].countOptions;
    for (let i = 0; i < opts.length; i++) {
      const c = opts[i];
      if (sum + c > remainingMines) break;
      path[idx] = c;
      rec(idx + 1, sum + c);
    }
  }
  rec(0, 0);

  return foundAny ? allowed : null;
}
