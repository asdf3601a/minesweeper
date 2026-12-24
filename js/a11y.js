/**
 * Keyboard navigation (ARIA grid) and live announcements.
 */

import { t } from './i18n.js';

/**
 * @param {HTMLElement} grid
 * @param {import('./game.js').Game} game
 * @param {{ open: (i: number) => void, flag: (i: number) => void, chord: (i: number) => void }} actions
 */
export function setupGridKeyboard(grid, game, actions) {
  let focusIndex = 0;
  /** @type {HTMLElement | null} */
  let activeBtn = null;

  function cellButton(index) {
    const r = (index / game.width) | 0;
    const c = index % game.width;
    const direct = grid.children[r]?.children[c];
    if (direct && Number(direct.dataset?.index) === index) return direct;
    return grid.querySelector(`[data-index="${index}"]`);
  }

  function setFocus(index, focusDom = true) {
    const total = game.width * game.height;
    if (index < 0 || index >= total) return;
    const prev = activeBtn?.isConnected ? activeBtn : cellButton(focusIndex);
    if (prev) prev.tabIndex = -1;
    focusIndex = index;
    const next = cellButton(focusIndex);
    activeBtn = next;
    if (next) {
      next.tabIndex = 0;
      if (focusDom) next.focus();
    }
  }

  function move(dr, dc) {
    const r = (focusIndex / game.width) | 0;
    const c = focusIndex % game.width;
    const nr = Math.max(0, Math.min(game.height - 1, r + dr));
    const nc = Math.max(0, Math.min(game.width - 1, c + dc));
    setFocus(nr * game.width + nc);
  }

  grid.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement && e.target.hasAttribute('data-index')) {
      setFocus(Number(e.target.dataset.index), false);
    }
  });

  grid.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || (e.ctrlKey && !['Home', 'End'].includes(e.key))) return;
    const target = e.target;
    if (!(target instanceof HTMLElement) || !target.hasAttribute('data-index')) return;

    const idx = Number(target.getAttribute('data-index'));
    focusIndex = idx;

    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        move(-1, 0);
        break;
      case 'ArrowDown':
        e.preventDefault();
        move(1, 0);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        move(0, -1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        move(0, 1);
        break;
      case 'Home':
        e.preventDefault();
        if (e.ctrlKey) setFocus(0);
        else setFocus(((focusIndex / game.width) | 0) * game.width);
        break;
      case 'End':
        e.preventDefault();
        if (e.ctrlKey) setFocus(game.width * game.height - 1);
        else {
          const r = (focusIndex / game.width) | 0;
          setFocus(r * game.width + game.width - 1);
        }
        break;
      case 'Enter':
        e.preventDefault();
        actions.open(focusIndex);
        break;
      case ' ':
        e.preventDefault();
        if (e.shiftKey) actions.flag(focusIndex);
        else actions.open(focusIndex);
        break;
      case 'f':
      case 'F':
        e.preventDefault();
        actions.flag(focusIndex);
        break;
      case 'c':
      case 'C':
        e.preventDefault();
        actions.chord(focusIndex);
        break;
      default:
        break;
    }
  });

  return {
    setFocus,
    getFocusIndex: () => focusIndex,
    /** Call after board re-render to restore tabindex */
    syncTabIndex() {
      const total = game.width * game.height;
      if (focusIndex >= total) focusIndex = 0;
      const current = cellButton(focusIndex);
      if (activeBtn === current && current?.isConnected && current.tabIndex === 0) return;
      const previous = activeBtn?.isConnected ? activeBtn : grid.querySelector('[tabindex="0"]');
      if (previous && previous !== current) previous.tabIndex = -1;
      if (current) current.tabIndex = 0;
      activeBtn = current;
    },
  };
}

/**
 * @param {import('./game.js').Game} game
 * @param {number} index
 */
export function cellAriaLabel(game, index) {
  const r = ((index / game.width) | 0) + 1;
  const c = (index % game.width) + 1;
  const revealed = game.revealed[index];
  const flagged = game.flagged[index];

  if (game.phase === 'lost') {
    if (game.mineMap?.[index] && index === game.explodedIndex) return t.cellMine(r, c);
    if (flagged && game.mineMap && !game.mineMap[index]) return t.cellWrongFlag(r, c);
    if (game.mineMap?.[index] && revealed) return t.cellMine(r, c);
  }

  if (flagged && !revealed) return t.cellFlagged(r, c);
  if (!revealed) return t.cellCovered(r, c);

  const n = game.adj ? game.adj[index] : 0;
  if (n === 9) return t.cellMine(r, c);
  if (n === 0) return t.cellEmpty(r, c);
  return t.cellNumber(r, c, n);
}

/**
 * @param {HTMLElement} liveEl
 * @param {string} message
 */
export function announce(liveEl, message) {
  // Clear then set to ensure re-announcement of same text
  liveEl.textContent = '';
  requestAnimationFrame(() => {
    liveEl.textContent = message;
  });
}
