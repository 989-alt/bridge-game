// 가장자리 제한(T14, logic/zoom.js edgeStep): 배율은 휠로만 바뀌고, 화면이 조각 밖으로 나가지 않게 하는 것은 초점 자리 제한뿐이다.
// 최소 배율 zoom.min 은 걸을 수 있는 곳 전부에서 전령을 화면 가운데에 둘 수 있는 가장 작은 고정 배율이다(T14 수정 1회차).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coverBlocks, centerRegions, nearestCenter, edgeStep, viewSize, stepZoom, createZoom } from '../../src/logic/zoom.js';
import { cellRects, covered } from '../../src/logic/camera.js';
import { gddToWorld, worldToScreen } from '../../src/logic/coords.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const rects = cellRects(map.cells), blocks = coverBlocks(rects), DT = 1 / 60, Z = cfg.zoom;
const o = { blocks, view: cfg.view, k: cfg.camera.follow, m: 1 / map.px_per_m };
const uv = (x, y) => { const w = gddToWorld(x, y, map.origin_gdd), s = worldToScreen(w.X, w.Y, 0, map.camera); return { u: s.u, v: s.v }; };
const viewOk = (c, zoom) => { const { vw, vh } = viewSize(zoom, cfg.view); return covered({ u0: c.u - vw / 2, u1: c.u + vw / 2, v0: c.v - vh / 2, v1: c.v + vh / 2 }, rects); };
const offset = (c, p, zoom) => { const { vw, vh } = viewSize(zoom, cfg.view); return Math.max(Math.abs(p.u - c.u) / (vw / 2), Math.abs(p.v - c.v) / (vh / 2)); };
// 걸을 수 있는 곳(GDD): manifest walk 에 origin_gdd 를 더한 사각형
const ox = map.origin_gdd.x ?? map.origin_gdd[0], oy = map.origin_gdd.y ?? map.origin_gdd[1];
const WX = [map.walk.x[0] + ox, map.walk.x[1] + ox], WY = [map.walk.y[0] + oy, map.walk.y[1] + oy];
// 배율 z 로 걸을 수 있는 곳을 훑어, 설 자리가 전령에서 가장 먼 몫(d)과 걸음 한 칸 사이 설 자리가 가장 크게 뛴 거리(m)
function scan(z, step = 0.05) {
  const { vw, vh } = viewSize(z, cfg.view), regs = centerRegions(blocks, vw, vh, o.m); let d = 0, jump = 0;
  const at = (x, y) => { const p = uv(x, y), c = nearestCenter(regs, p.u, p.v, vw, vh); return c ?? { u: NaN, v: NaN, d: Infinity }; };
  for (let y = WY[0]; y <= WY[1] + 1e-9; y += 0.37) { let prev = null; for (let x = WX[0]; x <= WX[1] + 1e-9; x += step) { const c = at(x, y); d = Math.max(d, c.d); if (prev) jump = Math.max(jump, Math.hypot(c.u - prev.u, c.v - prev.v)); prev = c; } }
  for (let x = WX[0]; x <= WX[1] + 1e-9; x += 0.5) { let prev = null; for (let y = WY[0]; y <= WY[1] + 1e-9; y += step) { const c = at(x, y); d = Math.max(d, c.d); if (prev) jump = Math.max(jump, Math.hypot(c.u - prev.u, c.v - prev.v)); prev = c; } }
  return { d, jump };
}

test('극대 블록: 덮인 화면은 블록 안에 들고, 블록 자체는 덮인다', () => {
  assert.ok(blocks.length > 0);
  for (const b of blocks) assert.equal(covered(b, rects), true);
  for (const zoom of [Z.min, Z.start, Z.max]) {
    const { vw, vh } = viewSize(zoom, cfg.view);
    for (const r of centerRegions(blocks, vw, vh, o.m)) for (const c of [{ u: r.u0, v: r.v0 }, { u: r.u1, v: r.v1 }, { u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2 }]) assert.equal(viewOk(c, zoom), true, `${zoom} ${c.u},${c.v}`);
  }
});

test('zoom.min 에서는 걸을 수 있는 곳 전부에서 전령을 화면 가운데에 둘 수 있다(자리 제한이 걸리지 않는다)', () => {
  const r = scan(Z.min);
  assert.ok(r.d <= 1e-9, `가운데에 못 두는 곳 ${r.d}`);
  assert.ok(r.jump <= 0.05 * Math.SQRT2 * 1.5, `설 자리가 뛴다 ${r.jump}`);
});

test('zoom.min 보다 0.01 넓히면 설 자리가 끊겨 카메라가 뛴다(0.45 가 가장 작은 고정 최소 배율인 근거)', () => {
  const r = scan(Z.min - 0.01);
  assert.ok(r.jump > 0.1, `0.44 에서도 이어진다 ${r.jump} — zoom.min 을 더 낮출 수 있다`);
  const r3 = scan(0.3);
  assert.ok(r3.jump > 5, `0.3 에서 설 자리가 ${r3.jump} m 뛴다`);
});

test('처음 자리(다리 가운데)·0.6배: 배율 그대로, 가운데가 전령', () => {
  const p = uv(60, 0); let c = { ...p };
  for (let i = 0; i < 120; i++) c = edgeStep(c, p, Z.start, DT, o);
  assert.equal(c.zoom, Z.start);
  assert.ok(Math.hypot(c.u - p.u, c.v - p.v) < 1e-9);
});

for (const zu of [Z.min, Z.start, Z.max]) {
  test(`배율 ${zu} 로 걸을 수 있는 곳 끝에서 끝까지 뛰고 돌아와도(y 양끝·가운데) 화면 밖이 안 보이고, 배율은 그대로, 전령은 화면 가운데 쪽`, () => {
    for (const y of [WY[0], 0, WY[1]]) {
      let x = 60, dir = -1, c = { ...uv(x, y) };
      for (let i = 0; i < 60 * 80; i++) {
        x += (dir * cfg.move.run) / 60; if (x < WX[0]) { x = WX[0]; dir = 1; } if (x > WX[1]) { x = WX[1]; dir = -1; }
        const p = uv(x, y); c = edgeStep(c, p, zu, DT, o);
        assert.equal(c.zoom, zu, '배율이 휠 없이 바뀌었다');
        assert.equal(viewOk(c, zu), true, `x ${x.toFixed(2)} y ${y} 화면 밖`);
        assert.ok(offset(c, p, zu) < 0.5, `x ${x.toFixed(2)} y ${y} 전령이 화면 가운데에서 멀다 ${offset(c, p, zu)}`);
      }
    }
  });
}

test('휠로 0.6 → 최소 → 최대 를 다리 양 끝과 가운데에서 굴려도 화면 밖이 안 보이고, 배율은 늘 휠 배율 그대로다', () => {
  for (const x of [WX[0], 60, WX[1]]) {
    const p = uv(x, 0); let c = { ...p }, z = createZoom(Z.start);
    for (let i = 0; i < 60; i++) c = edgeStep(c, p, z.zoom, DT, o);
    for (let i = 0; i < 300; i++) { z = stepZoom(z, i < 85 ? 100 : 0, DT, Z, false); c = edgeStep(c, p, z.zoom, DT, o); assert.equal(c.zoom, z.zoom); assert.equal(viewOk(c, c.zoom), true, `넓힘 x ${x} 스텝 ${i}`); }
    assert.equal(z.target, Z.min); assert.ok(Math.abs(c.zoom - Z.min) < 1e-3);
    assert.ok(offset(c, p, c.zoom) < 0.5, `전령이 화면 가운데에서 멀다 ${offset(c, p, c.zoom)}`);
    for (let i = 0; i < 300; i++) { z = stepZoom(z, i < 60 ? -100 : 0, DT, Z, false); c = edgeStep(c, p, z.zoom, DT, o); assert.equal(c.zoom, z.zoom); assert.equal(viewOk(c, c.zoom), true, `좁힘 x ${x} 스텝 ${i}`); }
    assert.equal(z.target, Z.max); assert.ok(Math.abs(c.zoom - Z.max) < 1e-9);
  }
});

test('dt 0 이면 가운데·배율이 그대로다', () => {
  const p = uv(30, 2), c = { ...uv(30, 0) };
  const r = edgeStep(c, p, Z.start, 0, o);
  assert.equal(r.u, c.u); assert.equal(r.v, c.v); assert.equal(r.zoom, Z.start);
});
