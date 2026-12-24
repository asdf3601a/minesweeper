import { Game } from './game.js';
import { sharedGenerator } from './generator.js';
import { t } from './i18n.js';
import { renderBoard, renderChrome, renderTime } from './ui.js';
import { setupGridKeyboard, announce } from './a11y.js';

const $ = (sel) => document.querySelector(sel);
const grid = $('#board');
const live = $('#live-status');
const help = $('#instructions');
const controls = {
  statusEl: $('#status-text'),
  mineCountEl: $('#mine-count'),
  timerEl: $('#timer'),
  difficultyEl: $('#difficulty'),
  reset: $('#btn-new'),
  again: $('#btn-play-again'),
};

const game = new Game({
  onChange: refresh,
  onTick: () => renderTime(controls.timerEl, game.seconds),
  onAnnounce(key) {
    announce(live, t[key]);
    if (key === 'statusWon') playTone(880);
    if (key === 'statusLost') playTone(110);
  },
});

const actions = {
  open(i) {
    if (!game.revealed[i] && !game.flagged[i] && ['idle', 'playing'].includes(game.phase)) {
      playTone(440);
    }
    game.open(i);
  },
  flag(i) {
    if (game.phase === 'playing' && !game.revealed[i]) playTone(game.flagged[i] ? 330 : 660);
    game.toggleFlag(i);
  },
  chord: (i) => game.chord(i),
};
const kb = setupGridKeyboard(grid, game, actions);

function refresh() {
  renderBoard(game, grid, {
    onOpen: actions.open,
    onFlag: actions.flag,
    onChord: actions.chord,
  });
  renderChrome(game, controls);
  kb.syncTabIndex();
}

function restart(difficulty, focusBoard) {
  if (difficulty) game.setDifficulty(difficulty);
  else game.newGame();
  grid.parentElement.scrollLeft = 0;
  kb.setFocus(0, focusBoard);
}

controls.reset.addEventListener('click', () => restart(null, false));
controls.again.addEventListener('click', () => restart(null, true));
controls.difficultyEl.querySelectorAll('[data-difficulty]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.difficulty !== game.difficulty) restart(btn.dataset.difficulty, false);
  });
});

$('.skip-link').addEventListener('click', (e) => {
  e.preventDefault();
  kb.setFocus(kb.getFocusIndex());
});
$('#help').addEventListener('click', () => help.showModal());
help.addEventListener('close', () => {
  help.querySelectorAll('details').forEach((section) => { section.open = false; });
});

document.addEventListener('keydown', (e) => {
  if (help.open || e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.isComposing) return;
  const difficulty = { 1: 'beginner', 2: 'intermediate', 3: 'expert' }[e.key];
  if (e.key.toLowerCase() === 'n' || difficulty) {
    e.preventDefault();
    restart(difficulty, true);
  }
});

const theme = $('#theme');
theme.addEventListener('click', () => {
  const dark = document.documentElement.classList.toggle('dark');
  theme.setAttribute('aria-pressed', String(dark));
});

const sound = $('#sound');
let audio;
sound.hidden = !window.AudioContext;
sound.addEventListener('click', () => {
  audio ??= new AudioContext();
  audio.resume();
  sound.setAttribute('aria-pressed', String(sound.getAttribute('aria-pressed') !== 'true'));
  playTone(660);
});

function playTone(frequency) {
  if (!audio || sound.getAttribute('aria-pressed') !== 'true') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.09, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.16);
}

refresh();
announce(live, t.statusReady);

const scheduleWarmup = () => sharedGenerator.warmup();
if (typeof requestIdleCallback === 'function') {
  requestIdleCallback(scheduleWarmup, { timeout: 1500 });
} else {
  setTimeout(scheduleWarmup, 0);
}
