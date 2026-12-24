import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTIES, placeMines, safeZone } from '../js/board.js';
import { Game } from '../js/game.js';
import { sharedGenerator } from '../js/generator.js';
import { cspForce, isFullySolvable } from '../js/solver/index.js';
import fixture from './fixtures/game.json' with { type: 'json' };

function position(phase = 'playing') {
  const { width, height, mineCount, mineMap, adj } = fixture.board;
  return Object.assign(new Game({ onChange() {} }), {
    phase, width, height, mineCount,
    mineMap: phase === 'idle' ? null : Uint8Array.from(mineMap),
    adj: phase === 'idle' ? null : Uint8Array.from(adj),
    revealed: new Uint8Array(width * height),
    flagged: new Uint8Array(width * height),
  });
}

test('空白區保留旗子，拔旗翻開最後一格才過關', async () => {
  const { input, expected } = fixture.flag;
  const game = position();
  game.toggleFlag(input.flag);
  await game.open(input.open);
  const before = { phase: game.phase, revealed: [...game.revealed] };
  game.toggleFlag(input.flag);
  await game.open(input.flag);
  const after = { phase: game.phase, minesLeft: game.minesLeft() };
  assert.deepEqual({ before, after }, expected);
});

test('插錯旗時快開會踩雷', async () => {
  const { input, expected } = fixture.chord;
  const game = position();
  await game.open(input.number);
  game.toggleFlag(input.flag);
  game.chord(input.number);
  assert.deepEqual({ phase: game.phase, explodedIndex: game.explodedIndex }, expected);
});

test('三種難度的首格安全區和地雷數正確', () => {
  for (const { level, start, expected } of fixture.starts) {
    const { width, height, mines } = DIFFICULTIES[level];
    const zone = safeZone(width, height, start);
    const map = placeMines(width, height, mines, zone, () => 0);
    assert.deepEqual(zone, new Set(expected.safe), level);
    assert.ok(expected.safe.every(i => map[i] === 0), level);
    assert.equal(map.reduce((a, b) => a + b), expected.mines, level);
  }
});

test('求解器能區分必須猜測和可推理的開局', () => {
  const { input, expected } = fixture.solver;
  const actual = input.starts.map(i => isFullySolvable(3, 1, input.mineMap, input.adj, 1, i));
  assert.deepEqual(actual, expected);
});

test('略過大型區域時不誤判其他區域', () => {
  const { input: { rows, mines }, expected } = fixture.boundary;
  // 數字為已翻開的格子，F 為旗子，點為未知格。
  const cells = rows.join('');
  const adj = Uint8Array.from(cells, Number);
  const revealed = Uint8Array.from(cells, c => /\d/.test(c));
  const flagged = Uint8Array.from(cells, c => c === 'F');
  assert.deepEqual(cspForce(rows[0].length, rows.length, adj, revealed, flagged, mines), expected);
});

test('開局失敗後可以重試', async (t) => {
  const { input, expected } = fixture.retry;
  const game = position('idle');
  const responses = [{ ok: false }, { ok: true, ...fixture.board }];
  t.mock.method(sharedGenerator, 'generate', async () => responses.shift());
  t.after(() => game.newGame());
  const attempt = async () => {
    await game.open(input.start);
    return { phase: game.phase, failed: game.generationFailed };
  };
  assert.deepEqual([await attempt(), await attempt()], expected);
});
