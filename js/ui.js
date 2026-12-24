/**
 * DOM rendering for board and chrome.
 */

import { t } from './i18n.js';
import { cellAriaLabel } from './a11y.js';

const FLAG_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path fill="#ff6359" d="M7 5c7-6 11 5 20 0v14c-9 5-13-6-20 0Z"/>
  <path d="M7 4v24m-4 0h10"/>
</svg>`;
const MINE_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true">
  <circle cx="8" cy="8" r="4" fill="currentColor"/>
  <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M13 3l-1.5 1.5M3 13l1.5-1.5"/>
</svg>`;

const STATE_COVERED = 0;
const STATE_FLAGGED = 1;
const STATE_WRONG_FLAG = 2;
const STATE_COVERED_FLAGGED_MINE = 3;
const STATE_MINE = 4;
const STATE_EXPLODED = 5;
const STATE_OPEN_BASE = 10; // 10 = empty, 11..18 = adj 1..8

/**
 * @typedef {{
 *   width: number,
 *   height: number,
 *   cells: HTMLButtonElement[],
 *   states: Int16Array,
 *   handlers: { onOpen: (i: number) => void, onFlag: (i: number) => void, onChord: (i: number) => void },
 * }} GridCache
 */

/** @type {WeakMap<HTMLElement, GridCache>} */
const gridCacheMap = new WeakMap();

/**
 * Attach delegated pointer, mouse, and touch listeners once per board element.
 * Preserves long-press flag protection against native contextmenu and synthetic clicks.
 * @param {HTMLElement} grid
 * @param {GridCache} cache
 */
function setupBoardDelegation(grid, cache) {
  let touching = false;
  let held = false;
  let pressTimer = 0;

  function cellIndex(target) {
    if (!(target instanceof Element)) return -1;
    const btn = target.closest('.cell');
    if (!btn || !grid.contains(btn)) return -1;
    return Number(btn.dataset.index);
  }

  grid.addEventListener('click', (e) => {
    const i = cellIndex(e.target);
    if (i < 0) return;
    e.preventDefault();
    cache.handlers.onOpen(i);
  });

  grid.addEventListener('contextmenu', (e) => {
    const i = cellIndex(e.target);
    if (i < 0) return;
    e.preventDefault();
    if (!touching && !e.sourceCapabilities?.firesTouchEvents) cache.handlers.onFlag(i);
  });

  grid.addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const i = cellIndex(e.target);
    if (i < 0) return;
    e.preventDefault();
    cache.handlers.onChord(i);
  });

  // Double-click chord
  grid.addEventListener('dblclick', (e) => {
    const i = cellIndex(e.target);
    if (i < 0) return;
    e.preventDefault();
    cache.handlers.onChord(i);
  });

  // Native contextmenu and synthetic clicks can follow the same long press.
  grid.addEventListener('touchstart', (e) => {
    clearTimeout(pressTimer);
    touching = true;
    held = false;
    const i = cellIndex(e.target);
    if (i < 0 || e.touches.length !== 1) return;
    pressTimer = setTimeout(() => {
      held = true;
      cache.handlers.onFlag(i);
    }, 450);
  }, { passive: true });

  grid.addEventListener('touchmove', () => clearTimeout(pressTimer), { passive: true });

  const endTouch = (e) => {
    clearTimeout(pressTimer);
    touching = false;
    if (held && e.cancelable) e.preventDefault();
  };
  grid.addEventListener('touchend', endTouch, { passive: false });
  grid.addEventListener('touchcancel', endTouch);
}

/**
 * Compute a compact integer signature representing the cell's complete visual & ARIA state.
 * @param {import('./game.js').Game} game
 * @param {number} i
 * @returns {number}
 */
function computeCellState(game, i) {
  const revealed = !!game.revealed[i];
  const flagged = !!game.flagged[i];
  const adj = game.adj ? game.adj[i] : 0;
  const isMine = game.mineMap ? !!game.mineMap[i] : false;

  if (flagged && !revealed && game.phase !== 'lost') return STATE_FLAGGED;
  if (!revealed) {
    if (game.phase === 'lost' && flagged) {
      return !isMine ? STATE_WRONG_FLAG : STATE_COVERED_FLAGGED_MINE;
    }
    return STATE_COVERED;
  }
  if (isMine || adj === 9) {
    return i === game.explodedIndex ? STATE_EXPLODED : STATE_MINE;
  }
  return STATE_OPEN_BASE + adj;
}

/**
 * @param {import('./game.js').Game} game
 * @param {HTMLElement} grid
 * @param {{ onOpen: (i: number) => void, onFlag: (i: number) => void, onChord: (i: number) => void }} handlers
 */
export function renderBoard(game, grid, handlers) {
  const { width, height } = game;
  const total = width * height;

  let cache = gridCacheMap.get(grid);
  if (!cache) {
    cache = { width: 0, height: 0, cells: [], states: new Int16Array(0), handlers };
    gridCacheMap.set(grid, cache);
    setupBoardDelegation(grid, cache);
  } else {
    cache.handlers = handlers;
  }

  // Rebuild structure only when size changes or grid was not yet populated
  const needRebuild =
    cache.width !== width ||
    cache.height !== height ||
    cache.cells.length !== total ||
    grid.childElementCount !== height ||
    Number(grid.dataset.width) !== width ||
    Number(grid.dataset.height) !== height;

  if (needRebuild) {
    grid.setAttribute('aria-rowcount', String(height));
    grid.setAttribute('aria-colcount', String(width));
    grid.style.setProperty('--cols', String(width));
    grid.style.setProperty('--rows', String(height));
    grid.dataset.width = String(width);
    grid.dataset.height = String(height);

    const frag = document.createDocumentFragment();
    const cells = new Array(total);

    for (let r = 0; r < height; r++) {
      const row = document.createElement('div');
      row.className = 'grid-row';
      row.setAttribute('role', 'row');
      const rowIdx = String(r + 1);
      row.setAttribute('aria-rowindex', rowIdx);

      for (let c = 0; c < width; c++) {
        const i = r * width + c;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-colindex', String(c + 1));
        btn.setAttribute('aria-rowindex', rowIdx);
        btn.dataset.index = String(i);
        btn.tabIndex = i === 0 ? 0 : -1;
        cells[i] = btn;
        row.appendChild(btn);
      }
      frag.appendChild(row);
    }

    grid.textContent = '';
    grid.appendChild(frag);
    cache.width = width;
    cache.height = height;
    cache.cells = cells;
    cache.states = new Int16Array(total).fill(-1);
  }

  const { cells, states } = cache;
  for (let i = 0; i < total; i++) {
    const nextState = computeCellState(game, i);
    if (states[i] !== nextState) {
      states[i] = nextState;
      applyCellState(game, cells[i], i, nextState);
    }
  }

  grid.classList.toggle('is-generating', game.phase === 'generating');
  grid.classList.toggle('is-won', game.phase === 'won');
  grid.classList.toggle('is-lost', game.phase === 'lost');
  grid.setAttribute('aria-busy', game.phase === 'generating' ? 'true' : 'false');
}

/**
 * Apply visual classes, content, and ARIA label for a cell whose state changed.
 * @param {import('./game.js').Game} game
 * @param {HTMLElement} btn
 * @param {number} i
 * @param {number} state
 */
function applyCellState(game, btn, i, state) {
  btn.setAttribute('aria-label', cellAriaLabel(game, i));

  if (state === STATE_FLAGGED) {
    btn.className = 'cell is-flagged';
    btn.removeAttribute('data-n');
    btn.innerHTML = FLAG_SVG;
    return;
  }

  if (state === STATE_COVERED || state === STATE_COVERED_FLAGGED_MINE) {
    btn.className = 'cell is-covered';
    btn.removeAttribute('data-n');
    if (btn.firstChild) btn.textContent = '';
    return;
  }

  if (state === STATE_WRONG_FLAG) {
    btn.className = 'cell is-covered is-wrong-flag';
    btn.removeAttribute('data-n');
    btn.innerHTML = FLAG_SVG + '<span class="wrong-x" aria-hidden="true">×</span>';
    return;
  }

  if (state === STATE_MINE || state === STATE_EXPLODED) {
    btn.className = state === STATE_EXPLODED ? 'cell is-open is-mine is-exploded' : 'cell is-open is-mine';
    btn.removeAttribute('data-n');
    btn.innerHTML = MINE_SVG;
    return;
  }

  const adj = state - STATE_OPEN_BASE;
  if (adj === 0) {
    btn.className = 'cell is-open is-empty';
    btn.removeAttribute('data-n');
    if (btn.firstChild) btn.textContent = '';
    return;
  }

  btn.className = 'cell is-open is-number';
  const numStr = String(adj);
  btn.dataset.n = numStr;
  btn.textContent = numStr;
}

export function renderTime(timer, seconds) {
  const next = String(seconds).padStart(3, '0');
  if (timer.textContent !== next) timer.textContent = next;
}

export function renderChrome(game, { mineCountEl, timerEl, statusEl, difficultyEl, again, reset }) {
  const left = game.minesLeft();
  const mineText = left < 0 ? '-' + String(-left).padStart(2, '0') : String(left).padStart(3, '0');
  if (mineCountEl.textContent !== mineText) mineCountEl.textContent = mineText;
  renderTime(timerEl, game.seconds);
  difficultyEl.querySelectorAll('[data-difficulty]').forEach((btn) => {
    const pressed = String(btn.dataset.difficulty === game.difficulty);
    if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
  });
  if (reset.dataset.phase !== game.phase) reset.dataset.phase = game.phase;
  const messages = {
    generating: t.statusGenerating,
    won: t.statusWon,
    lost: t.statusLost,
    idle: game.generationFailed ? t.statusGenFailed : '',
  };
  const msg = messages[game.phase] || '';
  if (statusEl.textContent !== msg) statusEl.textContent = msg;
  statusEl.hidden = !msg;
  again.hidden = game.phase !== 'won' && game.phase !== 'lost';
}
