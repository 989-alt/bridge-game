import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMover, stepMove, settleMove, blendOf, standBlend, norm360, shortestArc } from '../../src/logic/move.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const env = { mv: cfg.move, cam: map.camera, cycle: { walkSec: 1.1, runSec: 0.76, walkMps: 1.205, runMps: 2.56 } };
const DT = 1 / 60;

// 한 스텝: 이동 로직만 돌린다(충돌 없음)
function tick(m, inp, lock = {}) {
  const next = stepMove(m, inp, DT, { ...env, lock });
  return settleMove(m, next, DT, env);
}
function run(m, inp, sec, lock) { for (let i = 0; i < Math.round(sec * 60); i++) m = tick(m, inp, lock); return m; }

test('처음 상태는 서기이고 방향은 0 ~ 360 도로 맞춘다', () => {
  const m = createMover(60, 0, -90);
  assert.equal(m.facingDeg, 270);
  assert.deepEqual(m.blend, standBlend());
  assert.equal(norm360(-180), 180);
});

test('S+D 는 바닥에서 x 만 늘어난다', () => {
  const m = run(createMover(60, 0, 0), { ix: 1, iy: -1, run: false }, 3);
  assert.ok(Math.abs(m.y) < 1e-9, `y ${m.y}`);
  assert.ok(Math.abs(m.x - 60 - 3.9) < 0.2, `x ${m.x}`);
  assert.equal(m.facingDeg, 0);
});

test('속도는 걷기 1.3 으로, 뛰기는 2.9 로 지수로 따라간다', () => {
  const w = run(createMover(60, 0, 0), { ix: 1, iy: 0, run: false }, 1);
  assert.ok(Math.abs(w.speed - 1.3) < 0.01);
  const r = run(w, { ix: 1, iy: 0, run: true }, 1);
  assert.ok(Math.abs(r.speed - 2.9) < 0.01);
});

test('서기·걷기·뛰기 무게의 합은 1 이고 속도로 섞인다', () => {
  for (const s of [0, 0.3, 0.9, 1.3, 1.6, 2.05, 2.5, 2.9]) {
    const b = blendOf(s, 0);
    assert.ok(Math.abs(b.idle + b.walk + b.run - 1) < 1e-12, `속도 ${s}`);
  }
  assert.equal(blendOf(0, 0).idle, 1);
  assert.equal(blendOf(1.3, 0).run, 0);
  assert.ok(blendOf(2.9, 0).run > 0.99);
});

test('위상은 0 이상 1 미만으로 돌고 서 있어도 흐른다', () => {
  let m = createMover(60, 0, 0);
  for (let i = 0; i < 600; i++) { m = tick(m, { ix: 0, iy: 0, run: false }); assert.ok(m.phase >= 0 && m.phase < 1); }
  const a = tick(createMover(60, 0, 0), { ix: 0, iy: 0, run: false });
  assert.ok(a.phase > 0);
});

test('가까운 쪽으로 도는 각 차이는 -180 ~ 180 도다', () => {
  assert.ok(Math.abs(shortestArc((350 * Math.PI) / 180, (10 * Math.PI) / 180) - (20 * Math.PI) / 180) < 1e-9);
});
