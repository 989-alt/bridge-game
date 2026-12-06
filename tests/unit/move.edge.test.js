import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMover, stepMove, settleMove } from '../../src/logic/move.js';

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


const STAND = { ix: 0, iy: 0, run: false };

test('대각 속도: 한 키(D)와 두 키(W+D, W+A)가 모두 초속 1.3 m 이고 W+A 는 x 만 줄어든다', () => {
  for (const inp of [{ ix: 1, iy: 0 }, { ix: 1, iy: 1 }, { ix: -1, iy: 1 }, { ix: -1, iy: -1 }, { ix: 0, iy: 1 }]) {
    const m = run(createMover(60, 0, 0), { ...inp, run: false }, 2);
    assert.ok(Math.abs(m.speed - 1.3) < 0.01, `${JSON.stringify(inp)} 속도 ${m.speed}`);
    // 위치 변화율도 속도와 같다(1.4 배가 아니다)
    const a = run(m, { ...inp, run: false }, 1);
    assert.ok(Math.abs(Math.hypot(a.x - m.x, a.y - m.y) - 1.3) < 0.02, `${JSON.stringify(inp)} 이동 ${Math.hypot(a.x - m.x, a.y - m.y)}`);
  }
  const wa = run(createMover(60, 0, 0), { ix: -1, iy: 1, run: false }, 2);
  assert.ok(wa.x < 60 - 1 && Math.abs(wa.y) < 1e-9, `W+A 가 x 만 줄지 않았다: ${wa.x}, ${wa.y}`);
  assert.equal(wa.facingDeg, 180);
  const wd = run(createMover(60, 0, 0), { ix: 1, iy: 1, run: false }, 2);
  assert.ok(Math.abs(wd.x - 60) < 1e-9 && wd.y > 1, `W+D 가 y 만 늘지 않았다: ${wd.x}, ${wd.y}`);
});

test('W 와 S 를 같이 누르면(입력이 0) 속도 0 이고 자리가 그대로다', () => {
  const m = run(createMover(60, 0, 0), { ix: 0, iy: 0, run: false }, 1);
  assert.equal(m.speed, 0);
  assert.equal(m.x, 60);
  assert.equal(m.y, 0);
});

test('뛰다가 Shift 만 떼면 멈추지 않고 1초 뒤 초속 1.3 m(±0.1)로 내려온다', () => {
  let m = run(createMover(60, 0, 0), { ix: 1, iy: 0, run: true }, 3);
  assert.ok(m.speed > 2.85);
  m = tick(m, { ix: 1, iy: 0, run: false });
  assert.ok(m.speed > 1.3, '한 스텝 만에 멈추면 안 된다');
  m = run(m, { ix: 1, iy: 0, run: false }, 1);
  assert.ok(Math.abs(m.speed - 1.3) <= 0.1, `속도 ${m.speed}`);
});

test('키를 뗀 뒤 속도는 0으로 맞춰진다: 초속 0.01 m 아래에서 정확히 0 이고 1초 안이다', () => {
  for (const fast of [false, true]) {
    let m = run(createMover(60, 0, 0), { ix: 1, iy: 0, run: fast }, 2), steps = 0;
    while (m.speed > 0 && steps < 600) { m = tick(m, STAND); steps++; }
    assert.equal(m.speed, 0);
    assert.ok(steps <= 60, `${steps} 스텝(1초 = 60 스텝)`);
    assert.equal(m.blend.idle, 1);
  }
});

test('잠금: 이동이 잠긴 동안 방향 키를 눌러도 자리와 속도가 그대로고, 풀리면 누른 키대로 움직인다', () => {
  const held = { ix: 1, iy: 0, run: true };
  let m = createMover(60, 0, 0);
  for (let i = 0; i < 120; i++) m = tick(m, held, { move: true });
  assert.equal(m.x, 60);
  assert.equal(m.y, 0);
  assert.equal(m.speed, 0);
  assert.equal(m.moving, false);
  assert.equal(m.blend.idle, 1);
  m = run(m, held, 1, { move: false });
  assert.ok(m.x > 61 && m.speed > 2.5, `풀린 뒤 ${m.x}, ${m.speed}`);
});

test('돌아보기: lock.faceTo 가 주어지면 0.2초 안에 그 각을 보고, 350도에서 10도는 20도만 돌고, 자리는 그대로다', () => {
  let m = createMover(60, 0, 350);
  const log = [];
  for (let i = 0; i < 12; i++) { m = tick(m, STAND, { move: true, faceTo: 10 }); log.push(m.ang); }
  assert.ok(Math.abs(m.ang - (10 * Math.PI) / 180) < 1e-9, `각 ${(m.ang * 180) / Math.PI}`);
  assert.equal(m.facingDeg, 10);
  assert.equal(m.x, 60);
  assert.equal(m.y, 0);
  // 가까운 쪽(위로 20도)으로 돌았다: 도는 동안 각이 한 번도 180도 근처로 가지 않았다
  assert.ok(log.every((a) => Math.abs((a * 180) / Math.PI) < 20), '먼 쪽으로 돌았다');
  // 반대편(180도)도 12 스텝 안에 닿는다
  let n = createMover(60, 0, 0);
  for (let i = 0; i < 12; i++) n = tick(n, STAND, { faceTo: 180 });
  assert.ok(Math.abs(Math.abs(n.ang) - Math.PI) < 1e-6, `각 ${(n.ang * 180) / Math.PI}`);
  assert.equal(n.x, 60);
});

test('돌아보기 중에는 방향 키를 눌러도 제자리에서 그 각을 본다(faceTo 가 입력보다 앞선다)', () => {
  let m = createMover(60, 0, 0);
  for (let i = 0; i < 12; i++) m = tick(m, { ix: 1, iy: -1, run: true }, { move: false, faceTo: 180 });
  assert.equal(m.x, 60);
  assert.equal(m.y, 0);
  assert.equal(m.speed, 0);
  assert.equal(m.facingDeg, 180);
  assert.ok(Math.abs(Math.abs(m.ang) - Math.PI) < 1e-6);
});

test('막힘: 뛰면서 벽을 계속 밀어도 속도가 0 으로 가라앉아 서기 동작이 된다(걷기 무게가 남지 않는다)', () => {
  for (const fast of [false, true]) {
    let m = run(createMover(60, 0, 0), { ix: 1, iy: 0, run: fast }, 2);
    for (let i = 0; i < 300; i++) { // 충돌이 매번 이동을 되돌린다
      const next = stepMove(m, { ix: 1, iy: 0, run: fast }, DT, { ...env, lock: {} });
      m = settleMove(m, { ...next, x: m.x, y: m.y }, DT, env);
    }
    assert.equal(m.speed, 0);
    assert.equal(m.blend.idle, 1);
  }
});
