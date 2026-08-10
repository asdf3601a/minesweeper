/**
 * Game state machine for no-guess Minesweeper.
 */

import {
  DIFFICULTIES,
  floodReveal,
  isWon,
  minesRemaining,
  neighbors,
} from './board.js';
import { sharedGenerator } from './generator.js';

/** @typedef {'idle' | 'generating' | 'playing' | 'won' | 'lost'} GamePhase */

export class Game {
  /**
   * @param {object} hooks
   * @param {() => void} hooks.onChange
   * @param {(msg: string) => void} [hooks.onAnnounce]
   * @param {(info: { attempts: number }) => void} [hooks.onProgress]
   */
  constructor(hooks) {
    this.hooks = hooks;
    this.difficulty = 'beginner';
    /** @type {GamePhase} */
    this.phase = 'idle';
    this.width = 9;
    this.height = 9;
    this.mineCount = 10;
    this.mineMap = null;
    this.adj = null;
    this.revealed = null;
    this.flagged = null;
    this.startIndex = -1;
    this.seconds = 0;
    this._timer = null;
    this.explodedIndex = -1;
    this.genAttempts = 0;
    this.genMs = 0;
    this.resetBoardMeta();
  }

  resetBoardMeta() {
    const d = DIFFICULTIES[this.difficulty];
    this.width = d.width;
    this.height = d.height;
    this.mineCount = d.mines;
    const total = this.width * this.height;
    this.mineMap = null;
    this.adj = null;
    this.revealed = new Uint8Array(total);
    this.flagged = new Uint8Array(total);
    this.startIndex = -1;
    this.seconds = 0;
    this.explodedIndex = -1;
    this.genAttempts = 0;
    this.genMs = 0;
    this._stopTimer();
  }

  /**
   * @param {keyof typeof DIFFICULTIES} id
   */
  setDifficulty(id) {
    if (!DIFFICULTIES[id]) return;
    sharedGenerator.cancel();
    this.difficulty = id;
    this.phase = 'idle';
    this.resetBoardMeta();
    this._emit();
  }

  newGame() {
    sharedGenerator.cancel();
    this.phase = 'idle';
    this.resetBoardMeta();
    this._emit();
    this._announce('statusReady');
  }

  /**
   * @param {number} index
   */
  async open(index) {
    if (this.phase === 'won' || this.phase === 'lost' || this.phase === 'generating') return;
    if (this.flagged[index]) return;

    if (this.phase === 'idle') {
      await this._firstClick(index);
      return;
    }

    if (this.phase !== 'playing') return;
    if (this.revealed[index]) return;

    if (this.mineMap[index]) {
      this._lose(index);
      return;
    }

    floodReveal(this.width, this.height, this.adj, this.revealed, index);
    this._checkWin();
    this._emit();
  }

  /**
   * @param {number} index
   */
  toggleFlag(index) {
    if (this.phase === 'won' || this.phase === 'lost' || this.phase === 'generating') return;
    if (this.phase === 'idle') {
      // Allow flagging before start? Usually no — ignore until playing
      return;
    }
    if (this.revealed[index]) return;
    this.flagged[index] = this.flagged[index] ? 0 : 1;
    this._emit();
  }

  /**
   * Chord: if index is revealed number and flags match, open unflagged neighbors.
   * @param {number} index
   */
  chord(index) {
    if (this.phase !== 'playing') return;
    if (!this.revealed[index]) return;
    const n = this.adj[index];
    if (n < 1 || n > 8) return;

    let flags = 0;
    const unknown = [];
    for (const j of neighbors(this.width, this.height, index)) {
      if (this.flagged[j]) flags++;
      else if (!this.revealed[j]) unknown.push(j);
    }
    if (flags !== n) return;

    for (const j of unknown) {
      if (this.mineMap[j]) {
        this._lose(j);
        return;
      }
      floodReveal(this.width, this.height, this.adj, this.revealed, j);
    }
    this._checkWin();
    this._emit();
  }

  minesLeft() {
    return minesRemaining(this.mineCount, this.flagged);
  }

  /**
   * @param {number} index
   */
  async _firstClick(index) {
    this.phase = 'generating';
    this.startIndex = index;
    this.genAttempts = 0;
    this._emit();
    this._announce('statusGenerating');

    try {
      const result = await sharedGenerator.generate(
        {
          width: this.width,
          height: this.height,
          mines: this.mineCount,
          startIndex: index,
        },
        (info) => {
          this.genAttempts = info.attempts;
          this.hooks.onProgress?.(info);
          this._emit();
        },
      );

      if (!result.ok) {
        this.phase = 'idle';
        this._emit();
        this._announce('statusGenFailed');
        return;
      }

      this.mineMap = Uint8Array.from(result.mineMap);
      this.adj = Uint8Array.from(result.adj);
      this.genAttempts = result.attempts;
      this.genMs = result.ms;
      this.phase = 'playing';
      this._startTimer();
      floodReveal(this.width, this.height, this.adj, this.revealed, index);
      this._checkWin();
      this._emit();
      this._announce('statusPlaying');
    } catch (e) {
      if (String(e?.message || e) === 'cancelled') return;
      this.phase = 'idle';
      this._emit();
      this._announce('statusGenFailed');
    }
  }

  _checkWin() {
    if (this.mineMap && isWon(this.width, this.height, this.mineMap, this.revealed)) {
      this.phase = 'won';
      this._stopTimer();
      // Auto-flag remaining mines
      for (let i = 0; i < this.mineMap.length; i++) {
        if (this.mineMap[i]) this.flagged[i] = 1;
      }
      this._announce('statusWon');
    }
  }

  /**
   * @param {number} index
   */
  _lose(index) {
    this.phase = 'lost';
    this.explodedIndex = index;
    this._stopTimer();
    // Reveal all mines
    for (let i = 0; i < this.mineMap.length; i++) {
      if (this.mineMap[i]) this.revealed[i] = 1;
    }
    this._announce('statusLost');
    this._emit();
  }

  _startTimer() {
    this._stopTimer();
    this.seconds = 0;
    this._timer = setInterval(() => {
      this.seconds++;
      this._emit();
    }, 1000);
  }

  _stopTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  _emit() {
    this.hooks.onChange();
  }

  /**
   * @param {string} key
   */
  _announce(key) {
    this.hooks.onAnnounce?.(key);
  }
}
