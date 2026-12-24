/**
 * Main-thread API for no-guess board generation via Web Worker.
 */

/**
 * @typedef {{ width: number, height: number, mines: number, startIndex: number, maxAttempts?: number }} GenerateRequest
 * @typedef {{
 *   ok: true,
 *   mineMap: number[],
 *   adj: number[],
 *   attempts: number,
 *   ms: number
 * } | {
 *   ok: false,
 *   error: string,
 *   attempts: number
 * }} GenerateResult
 */

export class BoardGenerator {
  constructor() {
    /** @type {Worker | null} */
    this.worker = null;
    /** @type {boolean} */
    this._warmed = false;
    /** @type {number} */
    this._seq = 0;
    /** @type {Map<number, { resolve: Function, reject: Function, onProgress?: Function }>} */
    this._pending = new Map();
  }

  _ensureWorker() {
    if (this.worker) return;
    this._warmed = false;
    const worker = new Worker(new URL('../workers/generate-worker.js', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev) => {
      if (this.worker !== worker) return;
      const data = ev.data;
      if (data.type === 'ready') {
        this._warmed = true;
        return;
      }
      if (data.type === 'progress') {
        const p = this._pending.get(data.id);
        if (p?.onProgress) p.onProgress(data);
        return;
      }
      if (data.type === 'result') {
        const p = this._pending.get(data.id);
        if (!p) return;
        this._pending.delete(data.id);
        p.resolve(data.result);
      }
    };
    worker.onerror = (err) => {
      if (this.worker !== worker) return;
      worker.terminate();
      this.worker = null;
      this._warmed = false;
      for (const [, p] of this._pending) {
        p.reject(err);
      }
      this._pending.clear();
    };
    this.worker = worker;
  }

  /**
   * Preload the Worker and its solver modules during idle time without generating a board.
   */
  warmup() {
    if (typeof Worker === 'undefined' || this.worker) return;
    try {
      this._ensureWorker();
      this.worker.postMessage({ type: 'warmup' });
    } catch {
      this.worker = null;
      this._warmed = false;
    }
  }

  /**
   * @param {GenerateRequest} req
   * @param {(info: { attempts: number }) => void} [onProgress]
   * @returns {Promise<GenerateResult>}
   */
  generate(req, onProgress) {
    this._ensureWorker();
    const id = ++this._seq;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject, onProgress });
      this.worker.postMessage({ type: 'generate', id, ...req });
    });
  }

  /**
   * Cancel in-flight work by terminating the worker; keep idle worker alive for reuse.
   */
  cancel() {
    if (this._pending.size === 0) return;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this._warmed = false;
    }
    for (const [, p] of this._pending) {
      p.reject(new Error('cancelled'));
    }
    this._pending.clear();
  }
}

export const sharedGenerator = new BoardGenerator();
