import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { screenBox, inBox, assignShade, pickSolve, CLOTH_MARGIN_M, AO_SLOTS } from '../../src/logic/cull.js';
import { screenToFloor, worldToGdd } from '../../src/logic/coords.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json'), cam = map.camera, O = map.origin_gdd;
const SHADE_N = 3; // 인물당 그늘 자리: 몸 아래 1 + 발 2(actors.js)
// 초점에서 화면 가로 du, 화면 세로 dv(m) 만큼 떨어진 바닥의 GDD 자리
function atScreen(b, du, dv) { const w = screenToFloor(b.u + du, b.v + dv, cam); return worldToGdd(w.X, w.Y, O); }

test('열다섯: 0.5배 화면에 15명이 다 들어오면 15명 전부 무게 > 0 인 그늘 자리를 받는다', () => {
  const b = screenBox({ x: 12, y: 0, zoom: 0.5 }, cfg.view, cam, O);
  const pl = read('../../data/placement.json');
  // 실제 배치를 0.5배 화면 하나에 들어오게 모은다(가로 ±18 m, 세로 ±10 m 안에 고르게)
  const pos = Array.from({ length: 15 }, (_, i) => atScreen(b, -18 + (36 * i) / 14, ((i % 5) - 2) * 5));
  assert.equal(pl.npcs.length + 1, 15);
  for (const q of pos) assert.equal(inBox(b, q.x, q.y), true);
  // 무게: 0번(몸 아래)은 늘 0.36, 발은 들리면 0 이다. 가장 나쁜 경우로 발을 전부 들었다
  const W = [0.36, 0, 0];
  const out = assignShade(pos.map((q) => ({ onScreen: inBox(b, q.x, q.y), n: SHADE_N })), AO_SLOTS);
  assert.ok(out.length <= AO_SLOTS);
  const shaded = new Set(out.filter((e) => W[e.k] > 0).map((e) => e.who));
  assert.equal(shaded.size, 15);
  // 자리가 15 개뿐이어도 15명 전부다
  const tight = assignShade(pos.map(() => ({ onScreen: true, n: SHADE_N })), 15);
  assert.equal(new Set(tight.filter((e) => W[e.k] > 0).map((e) => e.who)).size, 15);
});

test('화면 밖 그늘: 화면 안 4명만 받고, 초점에서 더 가까운 화면 밖(대각) 11명은 하나도 받지 않는다', () => {
  const b = screenBox({ x: 60, y: 0, zoom: 0.5 }, cfg.view, cam, O);
  assert.ok(Math.abs(b.hw - 20) < 1e-9 && Math.abs(b.hh - 11.25) < 0.01);
  // 가로 19 m 는 안
  const side = atScreen(b, 19, 0);
  assert.equal(inBox(b, side.x, side.y), true);
  // 바닥에서 화면 세로 방향(바닥의 (-1, 1)/√2 쪽)으로 16 m: 화면 위 16 × sin 55° ≈ 13.1 m 라 밖이다. 초점에서는 20 m 안
  const k = 16 / Math.SQRT2, up = { x: 60 - k, y: k };
  assert.ok(Math.hypot(up.x - 60, up.y) < 20 && Math.hypot(side.x - 60, side.y) < 20);
  assert.equal(inBox(b, up.x, up.y), false);
  // 화면 안 4명(가로로 멀리)과 화면 밖이지만 초점에 더 가까운 11명(화면 대각 바깥)
  const inside = [atScreen(b, 19, 0), atScreen(b, -19, 0), atScreen(b, 18, 5), atScreen(b, -18, -5)];
  const outside = Array.from({ length: 11 }, (_, i) => atScreen(b, 0, (i % 2 ? 1 : -1) * (11.5 + i * 0.1)));
  for (const q of outside) assert.ok(Math.hypot(q.x - 60, q.y) < Math.min(...inside.map((p) => Math.hypot(p.x - 60, p.y))));
  const people = [...outside, ...inside].map((q) => ({ onScreen: inBox(b, q.x, q.y), n: SHADE_N }));
  const out = assignShade(people, AO_SLOTS), who = new Set(out.map((e) => e.who));
  for (let i = 0; i < 11; i++) assert.equal(who.has(i), false, `밖 ${i}`);
  for (let i = 11; i < 15; i++) assert.equal(who.has(i), true, `안 ${i}`);
});

test('돌아가며: 여유 사각형 안 2명, 밖 13명으로 120스텝 — 안은 매 스텝, 밖은 한 스텝에 1명 이하, 밖 각자 8번 이상', () => {
  const near = Array.from({ length: 15 }, (_, i) => i === 0 || i === 7);
  const count = new Array(15).fill(0);
  let c = -1;
  for (let s = 0; s < 120; s++) {
    const r = pickSolve(near, c); c = r.cursor;
    assert.equal(r.solve[0] && r.solve[7], true);
    assert.ok(r.solve.filter((v, i) => v && !near[i]).length <= 1);
    r.solve.forEach((v, i) => { if (v) count[i]++; });
  }
  near.forEach((n, i) => { if (!n) assert.ok(count[i] >= 8, `${i}: ${count[i]}`); });
  // 밖 인물이 0명이면 안 인물만 푼다
  const all = new Array(15).fill(true), r = pickSolve(all, 3);
  assert.deepEqual(r.solve, all); assert.equal(r.cursor, 3);
  const none = pickSolve([true, true], -1);
  assert.deepEqual(none.solve, [true, true]);
});

test('여유 경계: 화면 끝에서 여유만큼 밖은 안이고, 0.01 m 더 밖은 밖이다(가로·세로 모두)', () => {
  assert.ok(CLOTH_MARGIN_M >= 1.8);
  for (const zoom of [0.5, 1, 2]) {
    const b = screenBox({ x: 40, y: 1, zoom }, cfg.view, cam, O);
    for (const [su, sv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const edge = atScreen(b, su * (b.hw + CLOTH_MARGIN_M), sv * (b.hh + CLOTH_MARGIN_M));
      const past = atScreen(b, su * (b.hw + CLOTH_MARGIN_M + 0.01), sv * (b.hh + CLOTH_MARGIN_M + 0.01));
      assert.equal(inBox(b, edge.x, edge.y, CLOTH_MARGIN_M), true, `${zoom} ${su},${sv} 끝`);
      assert.equal(inBox(b, past.x, past.y, CLOTH_MARGIN_M), false, `${zoom} ${su},${sv} 밖`);
      assert.equal(inBox(b, edge.x, edge.y), false); // 화면 사각형으로는 밖
    }
  }
});
