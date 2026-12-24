/**
 * L3: Boundary CSP enumeration on connected components.
 * Forces cells that are mine (or safe) in every valid configuration.
 * Incorporates global remaining mine count vs interior cells.
 */

import { buildConstraints } from './subset.js';

const MAX_COMPONENT = 22;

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

  const boundarySet = new Set();
  for (const c of constraints) {
    for (const cell of c.cells) boundarySet.add(cell);
  }
  const boundary = [...boundarySet].sort((a, b) => a - b);
  const components = connectedComponents(boundary, constraints);

  let flaggedCount = 0;
  const total = width * height;
  for (let i = 0; i < total; i++) if (flagged[i]) flaggedCount++;
  const remainingMines = totalMines - flaggedCount;

  let interior = 0;
  for (let i = 0; i < total; i++) {
    if (!revealed[i] && !flagged[i] && !boundarySet.has(i)) interior++;
  }

  /** @type {{ cells: number[], solutions: Uint8Array[], mineCounts: number[] }[]} */
  const componentResults = [];
  let tooHard = false;

  for (const comp of components) {
    if (comp.length > MAX_COMPONENT) {
      tooHard = true;
      continue;
    }
    const compSet = new Set(comp);
    const localConstraints = constraints.filter((c) =>
      c.cells.every((x) => compSet.has(x)),
    );
    const solutions = enumerateComponent(comp, localConstraints);
    if (solutions.length === 0) continue;
    const mineCounts = solutions.map((sol) => {
      let m = 0;
      for (let i = 0; i < sol.length; i++) m += sol[i];
      return m;
    });
    componentResults.push({ cells: comp, solutions, mineCounts });
  }

  const mineSet = new Set();
  const safeSet = new Set();

  function forceFromResults(results) {
    mineSet.clear();
    safeSet.clear();
    for (const cr of results) {
      const { cells, solutions } = cr;
      if (!solutions.length) continue;
      const k = cells.length;
      const alwaysMine = new Uint8Array(k).fill(1);
      const alwaysSafe = new Uint8Array(k).fill(1);
      for (const sol of solutions) {
        for (let i = 0; i < k; i++) {
          if (sol[i]) alwaysSafe[i] = 0;
          else alwaysMine[i] = 0;
        }
      }
      for (let i = 0; i < k; i++) {
        if (alwaysMine[i]) mineSet.add(cells[i]);
        if (alwaysSafe[i]) safeSet.add(cells[i]);
      }
    }
  }

  forceFromResults(componentResults);

  // Partial enumeration cannot account for the mines in skipped components.
  if (componentResults.length === components.length && components.length <= 8) {
    const filtered = filterByGlobalMines(componentResults, remainingMines, interior);
    if (filtered) forceFromResults(filtered);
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
 * @returns {number[][]}
 */
function connectedComponents(boundary, constraints) {
  /** @type {Map<number, Set<number>>} */
  const graph = new Map();
  for (const b of boundary) graph.set(b, new Set());

  for (const c of constraints) {
    for (let i = 0; i < c.cells.length; i++) {
      for (let j = i + 1; j < c.cells.length; j++) {
        const a = c.cells[i];
        const b = c.cells[j];
        if (graph.has(a) && graph.has(b)) {
          graph.get(a).add(b);
          graph.get(b).add(a);
        }
      }
    }
  }

  const seen = new Set();
  const comps = [];
  for (const start of boundary) {
    if (seen.has(start)) continue;
    const stack = [start];
    const comp = [];
    seen.add(start);
    while (stack.length) {
      const u = stack.pop();
      comp.push(u);
      for (const v of graph.get(u) || []) {
        if (!seen.has(v)) {
          seen.add(v);
          stack.push(v);
        }
      }
    }
    comp.sort((a, b) => a - b);
    comps.push(comp);
  }
  return comps;
}

/**
 * @param {number[]} cells
 * @param {{ cells: number[], need: number }[]} constraints
 * @returns {Uint8Array[]}
 */
function enumerateComponent(cells, constraints) {
  const n = cells.length;
  /** @type {Map<number, number>} */
  const indexOf = new Map(cells.map((c, i) => [c, i]));

  /** @type {{ indices: number[], need: number }[]} */
  const local = [];
  for (const c of constraints) {
    const indices = [];
    let ok = true;
    for (const cell of c.cells) {
      const idx = indexOf.get(cell);
      if (idx === undefined) {
        ok = false;
        break;
      }
      indices.push(idx);
    }
    if (!ok) continue;
    local.push({ indices, need: c.need });
  }

  /** @type {Uint8Array[]} */
  const solutions = [];
  const assignment = new Uint8Array(n);

  function consistent(pos) {
    for (const { indices, need } of local) {
      let mines = 0;
      let open = 0;
      for (const i of indices) {
        if (i < pos) mines += assignment[i];
        else open++;
      }
      if (mines > need) return false;
      if (mines + open < need) return false;
    }
    return true;
  }

  function dfs(pos) {
    if (pos === n) {
      for (const { indices, need } of local) {
        let mines = 0;
        for (const i of indices) mines += assignment[i];
        if (mines !== need) return;
      }
      solutions.push(assignment.slice());
      return;
    }
    assignment[pos] = 0;
    if (consistent(pos + 1)) dfs(pos + 1);
    assignment[pos] = 1;
    if (consistent(pos + 1)) dfs(pos + 1);
  }

  // Fast path: full bit enumeration for n ≤ 16
  if (n <= 16 && local.length) {
    const masks = local.map(({ indices }) => {
      let m = 0;
      for (const i of indices) m |= 1 << i;
      return m;
    });
    const needs = local.map((l) => l.need);
    const limit = 1 << n;
    outer: for (let bits = 0; bits < limit; bits++) {
      for (let ci = 0; ci < masks.length; ci++) {
        if (popcount(bits & masks[ci]) !== needs[ci]) continue outer;
      }
      const sol = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        if (bits & (1 << i)) sol[i] = 1;
      }
      solutions.push(sol);
    }
    return solutions;
  }

  if (n === 0) return [new Uint8Array(0)];
  dfs(0);
  return solutions;
}

function popcount(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/**
 * @param {{ cells: number[], solutions: Uint8Array[], mineCounts: number[] }[]} componentResults
 * @param {number} remainingMines
 * @param {number} interior
 */
function filterByGlobalMines(componentResults, remainingMines, interior) {
  const m = componentResults.length;
  if (m === 0) return componentResults;

  const countOptions = componentResults.map((cr) => {
    const set = new Set(cr.mineCounts);
    return [...set].sort((a, b) => a - b);
  });

  /** @type {number[][]} */
  const viableTuples = [];
  const path = [];

  function rec(idx, sum) {
    if (idx === m) {
      const interiorMines = remainingMines - sum;
      if (interiorMines >= 0 && interiorMines <= interior) {
        viableTuples.push(path.slice());
      }
      return;
    }
    for (const c of countOptions[idx]) {
      if (sum + c > remainingMines) continue;
      path.push(c);
      rec(idx + 1, sum + c);
      path.pop();
    }
  }
  rec(0, 0);

  if (viableTuples.length === 0) return null;

  const allowedCounts = countOptions.map(() => new Set());
  for (const tuple of viableTuples) {
    for (let i = 0; i < m; i++) allowedCounts[i].add(tuple[i]);
  }

  return componentResults.map((cr, i) => {
    const allowed = allowedCounts[i];
    const solutions = [];
    const mineCounts = [];
    for (let s = 0; s < cr.solutions.length; s++) {
      if (allowed.has(cr.mineCounts[s])) {
        solutions.push(cr.solutions[s]);
        mineCounts.push(cr.mineCounts[s]);
      }
    }
    return { cells: cr.cells, solutions, mineCounts };
  });
}
