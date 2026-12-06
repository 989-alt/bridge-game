import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cellRects, viewRect, covered, followStep, gddToPixel, pixelToGdd } from '../../src/logic/camera.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const cam = map.camera, origin = map.origin_gdd, DT = 1 / 60;
const size = (zoom) => { const vw = cfg.view.base_view_m / zoom; return { vw, vh: (vw * cfg.view.height_px) / cfg.view.width_px }; };

test('조각 사이에 빈칸이 있으면 덮이지 않고 맞닿은 이음매는 덮인다', () => {
  const a = { u0: 0, v0: 0, u1: 10, v1: 10 };
  const touching = { u0: 10, v0: 0, u1: 20, v1: 10 }, gap = { u0: 10.01, v0: 0, u1: 20, v1: 10 };
  const r = { u0: 8, v0: 2, u1: 12, v1: 8 };
  assert.equal(covered(r, [a, touching]), true);
  assert.equal(covered(r, [a, gap]), false);
  assert.equal(covered(r, [a]), false); // 화면 사각형이 조각 밖으로 나간다
  assert.equal(covered({ u0: 1, v0: 1, u1: 9, v1: 9 }, [a]), true);
  // 위아래 이음매와 네 조각이 만나는 한 점
  const q = [{ u0: 0, v0: 0, u1: 5, v1: 5 }, { u0: 5, v0: 0, u1: 10, v1: 5 }, { u0: 0, v0: 5, u1: 5, v1: 10 }, { u0: 5, v0: 5, u1: 10, v1: 10 }];
  assert.equal(covered({ u0: 1, v0: 1, u1: 9, v1: 9 }, q), true);
  assert.equal(covered({ u0: 1, v0: 1, u1: 9, v1: 9 }, q.slice(0, 3)), false);
});

test('manifest 의 조각 25장은 빈칸 없이 이어진 한 덩어리다', () => {
  const rects = cellRects(map.cells), { vw, vh } = size(0.5);
  assert.equal(covered(viewRect(60, 0, vw, vh, cam, origin), rects), true);
});

test('그림의 끝에서 화면 사각형이 덮이지 않게 되면 카메라가 덮인 끝에서 멈추고 돌아오면 다시 가운데로 따라간다', () => {
  // 가로 세로 20 m 인 조각 한 장. 화면(가로 10 m, 세로 5.63 m)이 그 안에 든 자리까지만 설 수 있다
  const rects = [{ u0: -10, v0: -10, u1: 10, v1: 10 }], o = { rects, cam, origin, ...size(2), eps: 1e-4 };
  const ok = (p) => covered(viewRect(p.x, p.y, o.vw, o.vh, cam, origin), rects, 1e-4);
  let p = { x: 60, y: 0 };
  const far = { x: 60 + 200, y: 0 }; // 오른쪽 아래(남동) 멀리
  for (let i = 0; i < 600; i++) { p = followStep(p, far, DT, cfg.camera.follow, o); assert.ok(ok(p), `덮이지 않은 자리 ${p.x}`); }
  assert.ok(p.x > 60 && p.x < 100, `멈춘 자리 ${p.x}`);
  assert.ok(far.x - p.x > 50, '전령이 화면 가운데에서 벗어난다');
  const stop = { ...p };
  p = followStep(p, far, DT, cfg.camera.follow, o);
  assert.ok(Math.hypot(p.x - stop.x, p.y - stop.y) < 1e-4, '끝에서 더 가지 않는다');
  for (let i = 0; i < 400; i++) p = followStep(p, { x: 60, y: 0 }, DT, cfg.camera.follow, o);
  assert.ok(Math.hypot(p.x - 60, p.y) < 1e-3, '돌아오면 다시 가운데로 따라간다');
});

test('세계의 점을 화면의 점으로 바꿨다가 되돌리는 왕복이 배율 0.5, 1, 2 에서 0.001 m 안이다', () => {
  const focus = { x: 70, y: 1 };
  for (const zoom of [0.5, 1, 2]) {
    const { vw } = size(zoom);
    const c = gddToPixel(focus.x, focus.y, focus, vw, cfg.view, cam, origin);
    assert.ok(Math.abs(c.sx - 836) < 1e-9 && Math.abs(c.sy - 470.5) < 1e-9, `가운데 ${c.sx}, ${c.sy}`);
    for (const [x, y] of [[68, 1.5], [75, -3], [60, 0], [72.5, 3.7]]) {
      const s = gddToPixel(x, y, focus, vw, cfg.view, cam, origin), b = pixelToGdd(s.sx, s.sy, focus, vw, cfg.view, cam, origin);
      assert.ok(Math.hypot(b.x - x, b.y - y) < 0.001, `배율 ${zoom} (${x}, ${y}) → (${b.x}, ${b.y})`);
    }
  }
});
