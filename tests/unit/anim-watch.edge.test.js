import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWatch, watchPush, watchCount } from '../../src/logic/anim-watch.js';

const cfg = JSON.parse(readFileSync(new URL('../../data/config.json', import.meta.url))).watch;
const ALL = 15;
const sizes = () => Array.from({ length: ALL }, () => ({ pose: 4, cloth: 6 }));
const poseOf = (i, s) => [i, Math.sin(s * 0.2 + i), Math.cos(s * 0.13), 1];
const clothOf = (i, s) => [0, 0.01 * Math.sin(s * 0.3 + i), 0, 0.02, 0, 0];

test('처음 120스텝이 차기 전에 읽으면 모인 표본만으로 센다. 표본이 하나뿐이면 전원 멈춤, 옷자락 0, 오류 없음', () => {
  const w = createWatch(sizes(), cfg);
  assert.deepEqual(watchCount(w), { frozen: ALL, cloths: 0, nan: 0 }, '표본이 없을 때');
  watchPush(w, sizes().map((_, i) => poseOf(i, 0)), sizes().map((_, i) => clothOf(i, 0)));
  assert.deepEqual(watchCount(w), { frozen: ALL, cloths: 0, nan: 0 }, '표본 하나');
  for (let s = 1; s < 10; s++) watchPush(w, sizes().map((_, i) => poseOf(i, s)), sizes().map((_, i) => clothOf(i, s)));
  assert.deepEqual(watchCount(w), { frozen: 0, cloths: ALL, nan: 0 }, '표본 열 개(창의 일부)');
});

test('멈춘 인물: 15명 가운데 한 명만 120스텝 동안 뼈대가 그대로면 1, 그 인물이 다시 움직이면 0', () => {
  const w = createWatch(sizes(), cfg), still = 6;
  const push = (s, stop) => watchPush(w, sizes().map((_, i) => (stop && i === still ? poseOf(i, 0) : poseOf(i, s))), sizes().map((_, i) => clothOf(i, s)));
  for (let s = 0; s < 200; s++) push(s, false);
  assert.equal(watchCount(w).frozen, 0);
  for (let s = 200; s < 200 + cfg.window_steps; s++) push(s, true);
  assert.equal(watchCount(w).frozen, 1);
  push(400, false);
  assert.equal(watchCount(w).frozen, 0);
});

test('문턱: 옷자락이 문턱(cloth_eps_m)보다 작게 움직이면 빠지고, 수가 아닌 값은 세지 않고 nan 횟수가 는다', () => {
  assert.equal(cfg.cloth_eps_m, 0.0001);
  const w = createWatch([{ pose: 1, cloth: 3 }, { pose: 1, cloth: 3 }, { pose: 1, cloth: 3 }], cfg);
  for (let s = 0; s < cfg.window_steps; s++) {
    const a = Math.sin(s * 0.2);
    watchPush(w, [[a], [a], [a]], [[0.9 * cfg.cloth_eps_m * (a + 1) / 2, 0, 0], [0, 0.05 * a, 0], [0, 1.2 * cfg.cloth_eps_m * (a + 1) / 2, 0]]);
  }
  const c = watchCount(w);
  assert.equal(c.cloths, 2, '문턱의 0.9배만 움직인 첫 인물만 빠진다');
  assert.equal(c.nan, 0);
  // 수가 아닌 값: 그 스텝을 세지 않는다. 범위는 유한한 표본에서만 보고, nan 은 스텝마다 하나씩 는다
  const v = createWatch([{ pose: 1, cloth: 2 }, { pose: 1, cloth: 2 }], cfg);
  for (let s = 0; s < cfg.window_steps; s++) watchPush(v, [[s], [s]], [[NaN, s * 0.01], [0, 0]]);
  watchPush(v, [[0], [0]], [[0, Infinity], [0, 0]]);
  assert.deepEqual(watchCount(v), { frozen: 0, cloths: 0, nan: cfg.window_steps + 1 });
  watchPush(v, [[0], [0]], [[0, 0.5], [0, 0]]);
  watchPush(v, [[0], [0]], [[0, 0.6], [0, 0]]);
  assert.deepEqual(watchCount(v), { frozen: 0, cloths: 1, nan: cfg.window_steps + 1 });
});
