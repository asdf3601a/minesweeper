/**
 * DOM rendering for board and chrome.
 */

import { t } from './i18n.js';
import { cellAriaLabel } from './a11y.js';

const FLAG_SVG = `<svg class="icon-flag" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3 1v14h1.5V9H11l-1.2-2.5L11 4H4.5V1H3z"/></svg>`;
const MINE_SVG = `<svg class="icon-mine" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="4" fill="currentColor"/><path stroke="currentColor" stroke-width="1.5" d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M13 3l-1.5 1.5M3 13l1.5-1.5"/></svg>`;

/** Result overlay: trophy (win) / mine (loss) */
const WIN_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 3h10v2h2.5a1.5 1.5 0 0 1 1.5 1.5V8a4.5 4.5 0 0 1-4.2 4.49A5.01 5.01 0 0 1 13 15.9V17h3v2H8v-2h3v-1.1a5.01 5.01 0 0 1-3.8-3.41A4.5 4.5 0 0 1 3 8V6.5A1.5 1.5 0 0 1 4.5 5H7V3zm0 4H4.5V8A2.5 2.5 0 0 0 7 10.5V7zm10 3.5A2.5 2.5 0 0 0 19.5 8V7H17v3.5zM8 21h8v2H8v-2z"/></svg>`;
const LOST_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="5" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M5.6 18.4l1.8-1.8"/></svg>`;

/**
 * @param {import('./game.js').Game} game
 * @param {HTMLElement} grid
 * @param {{ onOpen: (i: number) => void, onFlag: (i: number) => void, onChord: (i: number) => void }} handlers
 */
export function renderBoard(game, grid, handlers) {
  const { width, height } = game;
  const total = width * height;

  grid.setAttribute('aria-rowcount', String(height));
  grid.setAttribute('aria-colcount', String(width));
  grid.style.setProperty('--cols', String(width));
  grid.style.setProperty('--rows', String(height));

  // Rebuild structure only when size changes
  const needRebuild =
    grid.childElementCount !== height ||
    Number(grid.dataset.width) !== width ||
    Number(grid.dataset.height) !== height;

  if (needRebuild) {
    grid.textContent = '';
    grid.dataset.width = String(width);
    grid.dataset.height = String(height);

    for (let r = 0; r < height; r++) {
      const row = document.createElement('div');
      row.className = 'grid-row';
      row.setAttribute('role', 'row');
      row.setAttribute('aria-rowindex', String(r + 1));

      for (let c = 0; c < width; c++) {
        const i = r * width + c;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-colindex', String(c + 1));
        btn.setAttribute('aria-rowindex', String(r + 1));
        btn.dataset.index = String(i);
        btn.tabIndex = i === 0 ? 0 : -1;

        btn.addEventListener('click', (e) => {
          e.preventDefault();
          handlers.onOpen(i);
        });
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          handlers.onFlag(i);
        });
        btn.addEventListener('auxclick', (e) => {
          if (e.button === 1) {
            e.preventDefault();
            handlers.onChord(i);
          }
        });
        // Double-click chord
        btn.addEventListener('dblclick', (e) => {
          e.preventDefault();
          handlers.onChord(i);
        });

        // Touch long-press flag
        let pressTimer = null;
        btn.addEventListener(
          'touchstart',
          (e) => {
            pressTimer = setTimeout(() => {
              pressTimer = null;
              handlers.onFlag(i);
            }, 450);
          },
          { passive: true },
        );
        const clearPress = () => {
          if (pressTimer) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
        };
        btn.addEventListener('touchend', clearPress);
        btn.addEventListener('touchmove', clearPress);
        btn.addEventListener('touchcancel', clearPress);

        row.appendChild(btn);
      }
      grid.appendChild(row);
    }
  }

  // Update cell states
  for (let i = 0; i < total; i++) {
    const btn = grid.querySelector(`[data-index="${i}"]`);
    if (!btn) continue;
    updateCell(game, btn, i);
  }

  grid.classList.toggle('is-generating', game.phase === 'generating');
  grid.classList.toggle('is-won', game.phase === 'won');
  grid.classList.toggle('is-lost', game.phase === 'lost');
  grid.setAttribute('aria-busy', game.phase === 'generating' ? 'true' : 'false');
}

/**
 * @param {import('./game.js').Game} game
 * @param {HTMLElement} btn
 * @param {number} i
 */
function updateCell(game, btn, i) {
  const revealed = !!game.revealed[i];
  const flagged = !!game.flagged[i];
  const adj = game.adj ? game.adj[i] : 0;
  const isMine = game.mineMap ? !!game.mineMap[i] : false;

  btn.className = 'cell';
  btn.removeAttribute('data-n');
  btn.setAttribute('aria-label', cellAriaLabel(game, i));
  btn.setAttribute('aria-pressed', flagged && !revealed ? 'true' : 'false');

  if (flagged && !revealed && game.phase !== 'lost') {
    btn.classList.add('is-flagged');
    btn.innerHTML = FLAG_SVG;
    return;
  }

  if (!revealed) {
    btn.classList.add('is-covered');
    btn.innerHTML = '';
    // Wrong flag on loss
    if (game.phase === 'lost' && flagged && !isMine) {
      btn.classList.add('is-wrong-flag');
      btn.innerHTML = FLAG_SVG + '<span class="wrong-x" aria-hidden="true">×</span>';
    }
    return;
  }

  btn.classList.add('is-open');
  if (isMine || adj === 9) {
    btn.classList.add('is-mine');
    if (i === game.explodedIndex) btn.classList.add('is-exploded');
    btn.innerHTML = MINE_SVG;
    return;
  }

  if (adj === 0) {
    btn.classList.add('is-empty');
    btn.innerHTML = '';
    return;
  }

  btn.classList.add('is-number');
  btn.dataset.n = String(adj);
  btn.textContent = String(adj);
}

/**
 * @param {import('./game.js').Game} game
 * @param {object} els
 */
export function renderChrome(game, els) {
  const { mineCountEl, timerEl, statusEl, difficultyEl, overlayEl, overlayTitle, overlayDesc } =
    els;

  if (mineCountEl) {
    mineCountEl.textContent = String(Math.max(0, game.minesLeft()));
  }
  if (timerEl) {
    timerEl.textContent = String(game.seconds).padStart(3, '0');
  }

  // Difficulty buttons
  if (difficultyEl) {
    difficultyEl.querySelectorAll('[data-difficulty]').forEach((btn) => {
      const id = btn.getAttribute('data-difficulty');
      const pressed = id === game.difficulty;
      btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      btn.classList.toggle('is-active', pressed);
    });
  }

  // Status text (visible)
  if (statusEl) {
    let text = t.statusReady;
    if (game.phase === 'generating') {
      text =
        game.genAttempts > 0
          ? t.statusGeneratingProgress(game.genAttempts)
          : t.statusGenerating;
    } else if (game.phase === 'playing') {
      text = t.statusPlaying;
    } else if (game.phase === 'won') {
      text = t.statusWon;
    } else if (game.phase === 'lost') {
      text = t.statusLost;
    }
    statusEl.textContent = text;
  }

  // Overlay on win/loss — icon + title; foot status carries the short line
  if (overlayEl) {
    const show = game.phase === 'won' || game.phase === 'lost';
    const wasHidden = overlayEl.hidden;
    overlayEl.hidden = !show;
    if (show) {
      const won = game.phase === 'won';
      overlayTitle.textContent = won ? t.wonTitle : t.lostTitle;
      const iconEl = overlayEl.querySelector('#result-icon');
      if (iconEl) {
        iconEl.classList.toggle('is-lost', !won);
        iconEl.innerHTML = won ? WIN_ICON_SVG : LOST_ICON_SVG;
      }
      if (overlayDesc) {
        overlayDesc.textContent = '';
        overlayDesc.hidden = true;
      }
      if (wasHidden) {
        const again = overlayEl.querySelector('#btn-play-again');
        again?.focus();
      }
    }
  }
}

export { t };
