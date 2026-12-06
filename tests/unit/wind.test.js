import test from 'node:test';
import assert from 'node:assert/strict';
import { windAt, windStep, windStart, noise1 } from '../../src/logic/wind.js';

test('잡음은 0~1 이고 정수 사이를 부드럽게 잇는다', () => {
  for (let x = -5; x < 5; x += 0.37) { const v = noise1(x); assert.ok(v >= 0 && v < 1, `${x}`); }
  assert.ok(Math.abs(noise1(2.0001) - noise1(2)) < 1e-3);
});

test('바람 값은 시험 장면의 식 그대로다(돌풍 0~1, 세기 3.2~11.7, 방향 17~39도)', () => {
  for (let t = 0; t < 60; t += 0.7) {
    const a = windAt(t);
    assert.ok(a.gust >= 0 && a.gust <= 1);
    assert.ok(Math.abs(Math.hypot(a.vec[0], a.vec[1]) - (3.2 + 8.5 * a.gust)) < 1e-9);
    const deg = (a.wa * 180) / Math.PI; assert.ok(deg >= 17 && deg <= 39, `${deg}`);
    assert.equal(a.flicker.length, 6);
  }
});

test('스텝은 dt 를 쌓는다: 시간, 위상, 눈이 밀린 거리', () => {
  let w = windStart(); assert.equal(w.t, 0); assert.equal(w.phase, 0);
  for (let i = 0; i < 60; i++) w = windStep(w, 1 / 60);
  assert.ok(Math.abs(w.t - 1) < 1e-9);
  assert.ok(w.phase > 3.2 * 0.99 && w.phase < 11.7);
  assert.ok(w.off[0] > 0 && w.off[1] > 0 && w.off[2] === 0);
  // 같은 dt 열이면 같은 값(실제 시계를 읽지 않는다)
  let v = windStart(); for (let i = 0; i < 60; i++) v = windStep(v, 1 / 60);
  assert.deepEqual(v, w);
});
