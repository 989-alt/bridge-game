import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gddToWorld, worldToGdd, worldToScreen, screenToFloor, screenDirToGdd, facingToSkin } from '../../src/logic/coords.js';

const map = JSON.parse(fs.readFileSync(new URL('../../assets/map/manifest.json', import.meta.url), 'utf8'));
const cam = map.camera, origin = map.origin_gdd;

test('방향 각 0, 90, 180, 270, 315, 360, -45 의 겉모습 번호는 2, 4, 6, 0, 1, 2, 1 이다(겉모습 번호)', () => {
  assert.deepEqual([0, 90, 180, 270, 315, 360, -45].map(facingToSkin), [2, 4, 6, 0, 1, 2, 1]);
  assert.deepEqual([45, 135, 225, -90, -135].map(facingToSkin), [3, 5, 7, 0, 7]);
});

test('GDD 좌표를 세계 좌표와 화면 좌표로 바꿨다가 바닥의 점이 제자리로 돌아온다(왕복)', () => {
  for (const [x, y] of [[60, 0], [11, -3.7], [109, 3.7], [105.5, 3.3], [14.25, -1.1]]) {
    const w = gddToWorld(x, y, origin), s = worldToScreen(w.X, w.Y, 0, cam), f = screenToFloor(s.u, s.v, cam), g = worldToGdd(f.X, f.Y, origin);
    assert.ok(Math.abs(g.x - x) < 1e-6 && Math.abs(g.y - y) < 1e-6, `${x},${y} → ${g.x},${g.y}`);
  }
  // 바닥에서 u = 0.7071 (X + Y), v = 0.5792 (Y - X) (TDD 1.1절)
  const s = worldToScreen(2, 1, 0, cam);
  assert.ok(Math.abs(s.u - 0.7071 * 3) < 1e-3 && Math.abs(s.v - 0.5792 * -1) < 1e-3);
});

test('W+A 는 x 만 주고 S+D 는 x 만 늘린다. W+D 는 y 만, S+A 는 y 만 준다(왕복 방향)', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const dir = (sx, sy) => screenDirToGdd(sx, sy, cam);
  let d = dir(-1, 1); // W+A
  assert.ok(near(d.dy, 0) && near(d.dx, -1));
  d = dir(1, -1); // S+D
  assert.ok(near(d.dy, 0) && near(d.dx, 1));
  d = dir(1, 1); // W+D
  assert.ok(near(d.dx, 0) && near(d.dy, 1));
  d = dir(-1, -1); // S+A
  assert.ok(near(d.dx, 0) && near(d.dy, -1));
  // W 하나는 x 가 줄고 y 가 는다. 단위 길이다
  d = dir(0, 1);
  assert.ok(d.dx < 0 && d.dy > 0 && near(Math.hypot(d.dx, d.dy), 1));
  assert.deepEqual(dir(0, 0), { dx: 0, dy: 0 });
});
