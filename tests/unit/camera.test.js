import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cellRects, viewRect, covered, followStep } from '../../src/logic/camera.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const rects = cellRects(map.cells), cam = map.camera, origin = map.origin_gdd, DT = 1 / 60;
const size = (zoom) => { const vw = cfg.view.base_view_m / zoom; return { vw, vh: (vw * cfg.view.height_px) / cfg.view.width_px }; };
const opt = (zoom) => ({ rects, cam, origin, ...size(zoom), eps: 1e-4 });

test('걷는 범위 안 어디서나 0.5배 화면이 조각에 덮인다', () => {
  const { vw, vh } = size(0.5);
  for (const [x, y] of [[12, -3.7], [12, 3.7], [60, 0], [108, -3.7], [108, 3.7]]) {
    assert.ok(covered(viewRect(x, y, vw, vh, cam, origin), rects), `(${x}, ${y})`);
  }
});

test('초점이 전령에 가까워지는 속도는 값 4.5 의 지수다', () => {
  const p = followStep({ x: 60, y: 0 }, { x: 61, y: 0 }, DT, cfg.camera.follow, opt(1));
  assert.ok(Math.abs(p.x - (60 + (1 - Math.exp(-4.5 / 60)))) < 1e-12 && p.y === 0);
});

test('전령이 멈춰 있으면 초점이 전령에 닿는다', () => {
  let p = { x: 60, y: 0 };
  for (let i = 0; i < 300; i++) p = followStep(p, { x: 66, y: 2 }, DT, cfg.camera.follow, opt(1));
  assert.ok(Math.hypot(p.x - 66, p.y - 2) < 1e-4);
});

test('조각 가장자리 이음매는 덮인 것으로 본다', () => {
  const a = { u0: 0, v0: 0, u1: 10, v1: 10 }, b = { u0: 10 + 5e-6, v0: 0, u1: 20, v1: 10 };
  assert.ok(covered({ u0: 5, v0: 2, u1: 15, v1: 8 }, [a, b]));
});

test('margin 을 주면 화면 사각형을 그만큼 넓혀 보므로 조각 끝에서 한 화소 앞에 선다', () => {
  const rects = [{ u0: -10, v0: -10, u1: 10, v1: 10 }], far = { x: 60 + 200, y: 0 };
  const stop = (margin) => { let p = { x: 60, y: 0 }; for (let i = 0; i < 900; i++) p = followStep(p, far, DT, cfg.camera.follow, { rects, cam, origin, ...size(2), eps: 1e-4, margin }); return p; };
  const a = stop(0), b = stop(0.0102), d = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(d > 0.005 && d < 0.05, `멈춘 자리 차 ${d}`);
});
