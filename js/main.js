/**
 * App bootstrap.
 */

import { Game } from './game.js';
import { t } from './i18n.js';
import { renderBoard, renderChrome } from './ui.js';
import { setupGridKeyboard, announce } from './a11y.js';

function $(sel) {
  return document.querySelector(sel);
}

const grid = $('#board');
const live = $('#live-status');
const statusEl = $('#status-text');
const mineCountEl = $('#mine-count');
const timerEl = $('#timer');
const difficultyEl = $('#difficulty');
const overlayEl = $('#result-overlay');
const overlayTitle = $('#overlay-title');
const overlayDesc = $('#overlay-desc');

const game = new Game({
  onChange: refresh,
  onAnnounce(key) {
    const map = {
      statusReady: t.statusReady,
      statusGenerating: t.statusGenerating,
      statusPlaying: t.statusPlaying,
      statusWon: t.statusWon,
      statusLost: t.statusLost,
      statusGenFailed: t.statusGenFailed,
    };
    announce(live, map[key] || key);
  },
  onProgress(info) {
    announce(live, t.statusGeneratingProgress(info.attempts));
  },
});

const kb = setupGridKeyboard(grid, game, {
  open: (i) => game.open(i),
  flag: (i) => game.toggleFlag(i),
  chord: (i) => game.chord(i),
});

function refresh() {
  renderBoard(game, grid, {
    onOpen: (i) => game.open(i),
    onFlag: (i) => game.toggleFlag(i),
    onChord: (i) => game.chord(i),
  });
  renderChrome(game, {
    mineCountEl,
    timerEl,
    statusEl,
    difficultyEl,
    overlayEl,
    overlayTitle,
    overlayDesc,
  });
  kb.syncTabIndex();
}

// Toolbar
$('#btn-new').addEventListener('click', () => {
  game.newGame();
  kb.setFocus(0, false);
});

$('#btn-play-again')?.addEventListener('click', () => {
  game.newGame();
  kb.setFocus(0, true);
});

difficultyEl.querySelectorAll('[data-difficulty]').forEach((btn) => {
  btn.addEventListener('click', () => {
    game.setDifficulty(btn.getAttribute('data-difficulty'));
    kb.setFocus(0, false);
  });
});

// Global shortcuts
document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.key === 'n' || e.key === 'N') {
    if (!e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      game.newGame();
      kb.setFocus(0, true);
    }
  }
  if (e.key === '1') {
    game.setDifficulty('beginner');
    kb.setFocus(0, false);
  }
  if (e.key === '2') {
    game.setDifficulty('intermediate');
    kb.setFocus(0, false);
  }
  if (e.key === '3') {
    game.setDifficulty('expert');
    kb.setFocus(0, false);
  }
});

// Initial paint
refresh();
announce(live, t.statusReady);
