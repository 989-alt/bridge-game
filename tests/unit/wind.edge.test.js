import test from 'node:test';
import assert from 'node:assert/strict';
import { windStep, windStart, snowBox, SNOW_BOX } from '../../src/logic/wind.js';

const BASE = 20; // config.json view.base_view_m
const viewOf = (zoom) => ({ w: BASE / zoom, h: (BASE / zoom) * 941 / 1672 });

test('눈 상자: 배율 0.5(화면 가로 40 m)에서 가로·세로가 화면보다 작지 않고, 배율 2 에서 30 m 보다 작아지지 않는다', () => {
  const v = viewOf(0.5), b = snowBox(v.w, BASE);
  assert.equal(v.w, 40);
  assert.ok(b[0] >= v.w && b[1] >= v.w && b[0] >= v.h && b[1] >= v.h, `${b}`);
  // 상자가 세계 축에 놓여도 화면 귀퉁이까지 덮는다: 귀퉁이의 세계 자리가 상자 반쪽(가장자리 흐림 0.86 안) 안이다
  const right = [0.7071, 0.7071, 0], up = [-0.5792, 0.5792, 0.5736];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const p = [0, 1, 2].map((i) => sx * right[i] * v.w / 2 + sy * up[i] * v.h / 2);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(p[i]) <= 0.86 * b[i] / 2, `귀퉁이 ${sx},${sy} 축 ${i}`);
  }
  assert.deepEqual(snowBox(viewOf(2).w, BASE), SNOW_BOX);
  assert.deepEqual(snowBox(viewOf(1).w, BASE), SNOW_BOX, '1배는 시험 장면의 30 m 그대로');
});

test('dt 가 0 이거나 상한 0.05 이고 한 시간 넘게 쌓여도 돌풍·바람·깜빡임이 유한하고 깜빡임은 0 보다 크다', () => {
  const check = (w) => {
    for (const v of [w.t, w.gust, w.phase, w.wa, w.spd, ...w.vec, ...w.off, ...w.flicker]) assert.ok(Number.isFinite(v), `${v}`);
    for (const f of w.flicker) assert.ok(f > 0, `${f}`);
  };
  let w = windStart(); check(w);
  w = windStep(w, 0); check(w); assert.equal(w.t, 0);
  for (let i = 0; i < 80000; i++) w = windStep(w, 0.05); // 4000초
  assert.ok(w.t > 3600); check(w);
  w = windStep(w, 0); check(w);
  w = windStep({ t: 1e6, phase: 1e7, off: [1e7, 1e7, 0] }, 0.05); check(w);
});
