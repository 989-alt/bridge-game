// T16-lowend (A): 느린 기기에서도 게임 시간이 실제 시간만큼 흐른다.
// 핵(kernel.js)은 화면 주사율 루프의 실제 간격 dt 를 logic/substep.js planSteps 로 하위 스텝 n 개(크기 h ≤ loop.sub_dt)로 나눠 시스템 step 을 n 번 부른다.
// 여기서는 그 계획에 이동 로직(전령 시스템과 같은 stepMove → settleMove, 충돌 없음)과 바람 시계를 물려 fps 마다 1초 동안 간 거리를 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planSteps } from '../../src/logic/substep.js';
import { createMover, stepMove, settleMove } from '../../src/logic/move.js';
import { windStart, windStep } from '../../src/logic/wind.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const env = { mv: cfg.move, cam: map.camera, cycle: { walkSec: 1.1, runSec: 0.76, walkMps: 1.205, runMps: 2.56 } };
const LOOP = cfg.loop;

// 화면 주사율 루프 흉내: 프레임마다 실제 간격 frameDt 가 들어오고, 핵처럼 계획대로 하위 스텝을 돈다. costMs = 하위 스텝 하나의 CPU 시간(핵이 잰 값)
function play(m, inp, fps, sec, frameDt = 1 / fps, costMs = 0) {
  let w = windStart(), steps = 0;
  for (let f = 0; f < Math.round(sec * fps); f++) {
    const p = planSteps(frameDt, LOOP, costMs);
    for (let i = 0; i < p.n; i++) {
      const next = stepMove(m, inp, p.h, env);
      m = settleMove(m, next, p.h, env);
      w = windStep(w, p.h);
      steps++;
    }
  }
  return { m, t: w.t, steps };
}
const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const WALK = { ix: 1, iy: 0, run: false }, RUN = { ix: 1, iy: 0, run: true };

test('fps: 15·20·30·60fps 에서 서 있다가 1초 걸은 거리가 60fps 와 2 % 안으로 같다', () => {
  const ref = dist(createMover(60, 0, 0), play(createMover(60, 0, 0), WALK, 60, 1).m);
  for (const fps of [15, 20, 30, 60]) {
    const m0 = createMover(60, 0, 0), r = play(m0, WALK, fps, 1), d = dist(m0, r.m);
    assert.ok(Math.abs(d - ref) / ref < 0.02, `${fps}fps 거리 ${d.toFixed(4)} m, 60fps ${ref.toFixed(4)} m`);
    assert.ok(Math.abs(r.t - 1) < 1e-9, `${fps}fps 바람 시계 ${r.t} 초(실제 1 초)`);
  }
});

test('fps: 이미 걷는 중이면 1초에 1.3 m, 뛰는 중이면 2.9 m(2 % 안) — fps 와 무관', () => {
  for (const [inp, v] of [[WALK, cfg.move.walk], [RUN, cfg.move.run]]) {
    const warm = play(createMover(60, 0, 0), inp, 60, 2).m;     // 속도를 다 올린 상태
    for (const fps of [15, 20, 30, 60]) {
      const d = dist(warm, play(warm, inp, fps, 1).m);
      assert.ok(Math.abs(d - v) / v < 0.02, `${fps}fps ${inp.run ? '뛰기' : '걷기'} ${d.toFixed(4)} m, 기대 ${v} m`);
    }
  }
});

test('fps: CPU 가 느려 예산이 걸려도(15·10·4fps, 하위 스텝 하나 25 ms) 최고 속도로 1초에 걷기 1.3 m·뛰기 2.9 m(2 % 안), 바람 시계도 실제 1초', () => {
  for (const [inp, v] of [[WALK, cfg.move.walk], [RUN, cfg.move.run]]) {
    const warm = play(createMover(60, 0, 0), inp, 60, 2).m;
    for (const fps of [15, 10, 4]) {
      const r = play(warm, inp, fps, 1, 1 / fps, 25), d = dist(warm, r.m);
      assert.ok(Math.abs(d - v) / v < 0.02, `${fps}fps·25ms ${inp.run ? '뛰기' : '걷기'} ${d.toFixed(4)} m, 기대 ${v} m`);
      assert.ok(Math.abs(r.t - 1) < 1e-9, `${fps}fps·25ms 바람 시계 ${r.t} 초`);
      assert.ok(r.steps <= Math.round(fps) * Math.max(1, Math.floor(LOOP.budget_ms / 25)), `스텝 수 ${r.steps}`);
    }
  }
});

test('fps: 하위 스텝 하나는 sub_dt 를 넘지 않고, 60fps 고정 dt(재생 도구)는 나누지 않는다', () => {
  for (const fps of [10, 15, 20, 24, 30, 45, 60, 120, 144]) {
    const dt = 1 / fps, p = planSteps(dt, LOOP);
    assert.ok(p.h <= LOOP.sub_dt * (1 + LOOP.eps) + 1e-12, `${fps}fps h=${p.h}`);
    assert.ok(Math.abs(p.n * p.h - dt) < 1e-12, `${fps}fps 합 ${p.n * p.h} ≠ ${dt}`);
  }
  const q = planSteps(1 / 60, LOOP);
  assert.equal(q.n, 1);
  assert.equal(q.h, 1 / 60);                                    // 고정 dt 경로는 비트까지 같다(대본 결과 불변)
  assert.deepEqual(planSteps(0, LOOP), { n: 0, h: 0, dropped: 0 });
});

test('상한: 탭을 오래 비웠다 돌아온 dt(수 초)는 하위 스텝 상한에서 끊고 나머지는 버린다', () => {
  const cap = LOOP.max_sub * LOOP.sub_dt;
  for (const dt of [0.5, 2, 10, 3600]) {
    const p = planSteps(dt, LOOP);
    assert.equal(p.n, LOOP.max_sub, `dt ${dt}`);
    assert.ok(Math.abs(p.n * p.h - cap) < 1e-9, `dt ${dt}: 흐른 시간 ${p.n * p.h}`);
    assert.ok(Math.abs(p.dropped - (dt - cap)) < 1e-9);
  }
  // 뛰던 전령이 10 초 멈춤 뒤에 가는 거리는 상한 시간 × 뛰기 속도를 넘지 않는다(순간이동 없음), 값은 다 유한하다(폭주 없음)
  const warm = play(createMover(60, 0, 0), RUN, 60, 2).m, r = play(warm, RUN, 1, 1, 10);
  assert.ok(dist(warm, r.m) <= cap * cfg.move.run + 1e-9, `멈춤 뒤 ${dist(warm, r.m)} m`);
  assert.ok([r.m.x, r.m.y, r.m.speed, r.m.phase].every(Number.isFinite));
  assert.equal(r.steps, LOOP.max_sub);
  // CPU 가 느려 하위 스텝 하나가 비싸면(costMs) 한 프레임 로직이 budget_ms 를 넘지 않게 스텝 수를 줄이고 스텝 크기를 키운다 — 시간은 잃지 않는다
  const slow = planSteps(1 / 4, LOOP, 15);                      // 하위 스텝 하나 15 ms
  assert.equal(slow.n, Math.floor(LOOP.budget_ms / 15));
  assert.ok(Math.abs(slow.n * slow.h - 1 / 4) < 1e-12 && slow.dropped === 0, '상한 전까지 경과 시간을 다 쓴다');
  const one = planSteps(1 / 4, LOOP, 500);                      // 아무리 느려도 한 번은 돈다
  assert.equal(one.n, 1); assert.equal(one.h, 1 / 4); assert.equal(one.dropped, 0);
  assert.deepEqual(planSteps(1 / 15, LOOP, 3), planSteps(1 / 15, LOOP)); // 빠르면 그대로
  assert.deepEqual(planSteps(1 / 60, LOOP, 500), { n: 1, h: 1 / 60, dropped: 0 });
  const long = planSteps(5, LOOP, 25);                          // 예산이 걸려도 긴 멈춤은 상한에서 끊는다
  assert.ok(Math.abs(long.n * long.h - cap) < 1e-9 && Math.abs(long.dropped - (5 - cap)) < 1e-9);
  // 음수·NaN dt 는 스텝을 돌지 않는다
  for (const bad of [-1, NaN, Infinity]) assert.equal(planSteps(bad, LOOP).n, 0, `dt ${bad}`);
});

// 수정 2회차: 가속·감속 중에도 거리가 스텝 크기와 무관하다(move.js 가 한 스텝 안의 지수 접근을 해석적으로 적분한다)
const FPS5 = [4, 10, 15, 30, 60], COSTS = [0, 25];
test('fps: 정지에서 출발해 1초 걷기·뛰기 거리가 4·10·15·30·60fps(하위 스텝 예산 있음·없음)에서 60fps 와 2 % 안', () => {
  for (const [inp, name] of [[WALK, '걷기'], [RUN, '뛰기']]) {
    const m0 = createMover(60, 0, 0), ref = dist(m0, play(m0, inp, 60, 1).m);
    for (const fps of FPS5) for (const c of COSTS) {
      const d = dist(m0, play(m0, inp, fps, 1, 1 / fps, c).m);
      assert.ok(Math.abs(d - ref) / ref < 0.02, `${name} ${fps}fps·cost ${c}ms ${d.toFixed(4)} m, 60fps ${ref.toFixed(4)} m (${(100 * (d - ref) / ref).toFixed(2)} %)`);
    }
  }
});

test('fps: 감속(뛰다가 걷기로) 1초 거리와 키를 뗀 뒤 정지가 4·10·15·30·60fps 에서 60fps 와 2 % 안', () => {
  const running = play(createMover(60, 0, 0), RUN, 60, 2).m;
  const ref = dist(running, play(running, WALK, 60, 1).m);
  const stop = { ix: 0, iy: 0, run: false };
  for (const fps of FPS5) for (const c of COSTS) {
    const r = play(running, WALK, fps, 1, 1 / fps, c), d = dist(running, r.m);
    assert.ok(Math.abs(d - ref) / ref < 0.02, `뛰기→걷기 ${fps}fps·cost ${c}ms ${d.toFixed(4)} m, 60fps ${ref.toFixed(4)} m`);
    const s = play(r.m, stop, fps, 1, 1 / fps, c);
    assert.ok(dist(r.m, s.m) < 1e-12 && s.m.speed === 0, `키를 뗀 뒤 ${fps}fps·cost ${c}ms 속도 ${s.m.speed}`);
  }
});
