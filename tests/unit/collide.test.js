import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBodies, clampWalk, pushOut, overlapCount, moveCircle, walkGdd } from '../../src/logic/collide.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const map = read('../../assets/map/manifest.json'), pl = read('../../data/placement.json'), cfg = read('../../data/config.json');
const walk = walkGdd(map), R = cfg.move.player_r;
const npcs = pl.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, r: cfg.move.npc_r }));
const bodies = buildBodies(map, npcs);

test('걷는 범위는 manifest 의 walk 에 origin_gdd 를 더한 x 11~109, y ±3.7 이다', () => {
  assert.deepEqual(walk, { x: [11, 109], y: [-3.7, 3.7] });
  assert.deepEqual(clampWalk({ x: 0, y: 9 }, walk), { x: 11, y: 3.7 });
});

test('부딪힐 것은 충돌체 17개와 NPC 14명의 원이다', () => {
  assert.equal(bodies.length, map.colliders.length + 14);
  assert.equal(bodies.filter((b) => b.shape === 'circle' && b.r === 0.4).length, 14);
});

test('원 충돌체에 들어간 전령은 닿지 않는 가장 가까운 자리로 밀려 나온다', () => {
  const c = { shape: 'circle', cx: 10, cy: 5, r: 1 };
  const p = pushOut({ x: 10.2, y: 5 }, R, c);
  assert.ok(Math.abs(p.x - (10 + 1 + R)) < 1e-3 && p.y === 5, `${p.x}, ${p.y}`);
  assert.equal(pushOut({ x: 20, y: 5 }, R, c).x, 20);
});

test('돌아간 상자는 상자의 기울기대로 밀어낸다(수레)', () => {
  const cart = bodies.find((b) => b.id === 'cart');
  // 수레 중심은 GDD (103.5, 0.3). 상자 속에서 시작하면 바깥으로 나온다
  const p = pushOut({ x: cart.cx, y: cart.cy }, R, cart);
  assert.equal(overlapCount(p, R, [cart], { x: [-1e9, 1e9], y: [-1e9, 1e9] }), 0);
  assert.ok(Math.hypot(p.x - cart.cx, p.y - cart.cy) > 1.1);
});

test('겹침 세기는 밀어내기와 따로 잰다: 범위 밖과 겹친 충돌체를 센다', () => {
  assert.equal(overlapCount({ x: 60, y: 0 }, R, bodies, walk), 0);
  assert.equal(overlapCount({ x: 60, y: 4 }, R, bodies, walk), 1);
  assert.equal(overlapCount({ x: 10.5, y: 0.4 }, R, bodies, walk), 3); // 범위 밖 + 병사 둘(guard_3, guard_4)
});

test('열린 곳에서는 가려던 자리로 그대로 간다', () => {
  const r = moveCircle({ x: 60, y: 0 }, { x: 60.02, y: 0.01 }, R, bodies, walk);
  assert.deepEqual([r.x, r.y, r.discarded], [60.02, 0.01, false]);
});

test('난간(y 3.7)에 대고 밀면 y 가 3.7 에서 멈추고 x 는 미끄러진다', () => {
  const r = moveCircle({ x: 60, y: 3.7 }, { x: 60.05, y: 3.75 }, R, bodies, walk);
  assert.equal(r.y, 3.7);
  assert.equal(r.x, 60.05);
});
