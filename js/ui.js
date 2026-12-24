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

/**
 * @param {import('./game.js').Game} game
 * @param {HTMLElement} grid
 * @param {{ onOpen: (i: number) => void, onFlag: (i: number) => void, onChord: (i: number) => void }} handlers
 */
export function renderBoard(game, grid, handlers) {
  const { width, height } = game;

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
          if (!touching && !e.sourceCapabilities?.firesTouchEvents) handlers.onFlag(i);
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

        // Native contextmenu and synthetic clicks can follow the same long press.
        let touching = false;
        let held = false;
        let pressTimer;
        btn.addEventListener('touchstart', (e) => {
          touching = true;
          held = false;
          if (e.touches.length !== 1) return;
          pressTimer = setTimeout(() => {
            held = true;
            handlers.onFlag(i);
          }, 450);
        }, { passive: true });
        btn.addEventListener('touchmove', () => clearTimeout(pressTimer), { passive: true });
        const endTouch = (e) => {
          clearTimeout(pressTimer);
          touching = false;
          if (held && e.cancelable) e.preventDefault();
        };
        btn.addEventListener('touchend', endTouch, { passive: false });
        btn.addEventListener('touchcancel', endTouch);

        row.appendChild(btn);
      }
      grid.appendChild(row);
    }
  }

  grid.querySelectorAll('.cell').forEach((btn, i) => updateCell(game, btn, i));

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

export function renderTime(timer, seconds) {
  timer.textContent = String(seconds).padStart(3, '0');
}

export function renderChrome(game, { mineCountEl, timerEl, statusEl, difficultyEl, again, reset }) {
  const left = game.minesLeft();
  mineCountEl.textContent = left < 0 ? '-' + String(-left).padStart(2, '0') : String(left).padStart(3, '0');
  renderTime(timerEl, game.seconds);
  difficultyEl.querySelectorAll('[data-difficulty]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.difficulty === game.difficulty));
  });
  reset.dataset.phase = game.phase;
  const messages = {
    generating: t.statusGenerating,
    won: t.statusWon,
    lost: t.statusLost,
    idle: game.generationFailed ? t.statusGenFailed : '',
  };
  statusEl.textContent = messages[game.phase] || '';
  statusEl.hidden = !statusEl.textContent;
  again.hidden = game.phase !== 'won' && game.phase !== 'lost';
}
