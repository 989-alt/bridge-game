import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { screenBox, inBox, assignShade, pickSolve, CLOTH_MARGIN_M } from '../../src/logic/cull.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const box = (x, y, zoom) => screenBox({ x, y, zoom }, cfg.view, map.camera, map.origin_gdd);

test('화면 사각형의 크기는 배율을 따른다: 1배 가로 20 m, 0.5배 40 m, 세로는 화면 비율', () => {
  for (const [z, w] of [[1, 20], [0.5, 40], [2, 10]]) {
    const b = box(60, 0, z);
    assert.ok(Math.abs(2 * b.hw - w) < 1e-9);
    assert.ok(Math.abs(b.hh / b.hw - cfg.view.height_px / cfg.view.width_px) < 1e-9);
  }
});

test('초점 자리는 안이고, 다리 축으로 멀리 간 자리는 밖이다', () => {
  const b = box(60, 0, 1);
  assert.equal(inBox(b, 60, 0), true);
  assert.equal(inBox(b, 14, 0), false);
  assert.equal(inBox(b, 105.5, 3.3), false);
  assert.ok(CLOTH_MARGIN_M >= 1.8);
});

test('그늘 자리: 자리가 넉넉하면 화면 안 인물의 자리를 전부 준다', () => {
  const out = assignShade([{ onScreen: true, n: 3 }, { onScreen: false, n: 3 }, { onScreen: true, n: 3 }], 45);
  assert.equal(out.length, 6);
  assert.deepEqual([...new Set(out.map((e) => e.who))].sort(), [0, 2]);
});

test('그늘 자리: 자리가 모자라면 먼저 인물마다 0번 자리를 하나씩 준다', () => {
  const people = Array.from({ length: 6 }, () => ({ onScreen: true, n: 3 }));
  const out = assignShade(people, 8);
  assert.equal(out.length, 8);
  assert.deepEqual(out.slice(0, 6).map((e) => [e.who, e.k]), [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);
});

test('돌려 풀기: 안 인물은 전부, 밖 인물은 하나씩 차례로', () => {
  const near = [true, false, false, true];
  let c = -1; const seq = [];
  for (let k = 0; k < 4; k++) { const r = pickSolve(near, c); c = r.cursor; seq.push(r.solve.map((v, i) => (v && !near[i] ? i : -1)).filter((i) => i >= 0)); assert.equal(r.solve[0] && r.solve[3], true); }
  assert.deepEqual(seq, [[1], [2], [1], [2]]);
});
