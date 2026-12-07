// 가장자리 배율(T14, logic/zoom.js edgeStep): 0.3배까지 넓혀도 화면이 조각 밖으로 나가지 않고, 전령은 화면 안에 남고, 배율이 튀지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coverBlocks, centerRegions, nearestCenter, fitZoom, edgeStep, viewSize, stepZoom, createZoom } from '../../src/logic/zoom.js';
import { cellRects, covered } from '../../src/logic/camera.js';
import { gddToWorld, worldToScreen } from '../../src/logic/coords.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json');
const rects = cellRects(map.cells), blocks = coverBlocks(rects), DT = 1 / 60, Z = cfg.zoom;
const o = { blocks, z: Z, view: cfg.view, k: cfg.camera.follow, keep: cfg.camera.keep, rate: cfg.camera.edge_rate, m: 1 / map.px_per_m };
const uv = (x, y) => { const w = gddToWorld(x, y, map.origin_gdd), s = worldToScreen(w.X, w.Y, 0, map.camera); return { u: s.u, v: s.v }; };
const viewOk = (c, zoom) => { const { vw, vh } = viewSize(zoom, cfg.view); return covered({ u0: c.u - vw / 2, u1: c.u + vw / 2, v0: c.v - vh / 2, v1: c.v + vh / 2 }, rects); };
const offset = (c, p, zoom) => { const { vw, vh } = viewSize(zoom, cfg.view); return Math.max(Math.abs(p.u - c.u) / (vw / 2), Math.abs(p.v - c.v) / (vh / 2)); };

test('극대 블록: 덮인 화면은 블록 안에 들고, 블록 자체는 덮인다', () => {
  assert.ok(blocks.length > 0);
  for (const b of blocks) assert.equal(covered(b, rects), true);
  // 블록을 줄인 설 자리의 가운데에 선 화면은 덮인다(배율 0.3, 0.6, 1.2)
  for (const zoom of [Z.min, Z.start, Z.max]) {
    const { vw, vh } = viewSize(zoom, cfg.view);
    for (const r of centerRegions(blocks, vw, vh, o.m)) for (const c of [{ u: r.u0, v: r.v0 }, { u: r.u1, v: r.v1 }, { u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2 }]) assert.equal(viewOk(c, zoom), true, `${zoom} ${c.u},${c.v}`);
  }
});

test('0.3배에서는 설 자리가 다리를 따라 끊긴다 — 건너는 동안만 배율을 거든다(근거)', () => {
  const { vw, vh } = viewSize(Z.min, cfg.view), regs = centerRegions(blocks, vw, vh, o.m);
  // 다리의 북서 끝 쪽(GDD x 20)과 가운데(x 60)에서 고른 설 자리는 서로 다른 사각형이고, 둘 사이 가운데 자리는 0.3배로 덮이지 않는다
  const a = uv(20, 0), b = uv(60, 0), ca = nearestCenter(regs, a.u, a.v, vw, vh), cb = nearestCenter(regs, b.u, b.v, vw, vh);
  assert.ok(ca.d <= o.keep && cb.d <= o.keep);
  const mid = { u: (ca.u + cb.u) / 2, v: (ca.v + cb.v) / 2 };
  assert.equal(viewOk(mid, Z.min), false);
  assert.equal(regs.some((r) => mid.u >= r.u0 && mid.u <= r.u1 && mid.v >= r.v0 && mid.v <= r.v1), false);
  // 그래도 어느 자리에서든 맞는 배율은 0.3 이다(전령이 keep 몫 안에 드는 설 자리가 있다)
  for (let x = 8; x <= 112; x += 2) { const p = uv(x, 0); assert.equal(fitZoom(blocks, p.u, p.v, Z.min, Z, cfg.view, o.keep, o.m), Z.min, `x ${x}`); }
});

test('처음 자리(다리 가운데)·0.6배는 가장자리 거들기가 없다: 배율 그대로, 가운데가 전령', () => {
  const p = uv(60, 0); let c = { ...p, boost: 1 };
  for (let i = 0; i < 120; i++) c = edgeStep(c, p, Z.start, DT, o);
  assert.equal(c.zoom, Z.start); assert.equal(c.boost, 1);
  assert.ok(Math.hypot(c.u - p.u, c.v - p.v) < 1e-9);
});

for (const zu of [Z.min, 0.45, Z.start, Z.max]) {
  test(`배율 ${zu} 로 다리 끝에서 끝까지 뛰고 돌아와도(y −3, 0, 3) 화면 밖이 안 보이고 전령은 화면 안, 한 스텝 배율 변화는 작다`, () => {
    for (const y of [-3, 0, 3]) {
      let x = 60, dir = -1, c = { ...uv(x, y), boost: 1 }, prev = null;
      for (let i = 0; i < 60 * 80; i++) {
        x += (dir * 2.9) / 60; if (x < 8) dir = 1; if (x > 112) dir = -1;
        const p = uv(x, y); c = edgeStep(c, p, zu, DT, o);
        assert.ok(c.zoom >= zu - 1e-12 && c.zoom <= Z.max + 1e-12, `배율 ${c.zoom}`);
        assert.equal(viewOk(c, c.zoom), true, `x ${x.toFixed(2)} y ${y} 화면 밖`);
        assert.ok(offset(c, p, c.zoom) < 0.9, `x ${x.toFixed(2)} y ${y} 전령이 화면 가장자리 ${offset(c, p, c.zoom)}`);
        if (prev !== null) assert.ok(Math.abs(Math.log(c.zoom / prev)) <= cfg.camera.edge_rate * DT + 1e-9, `배율이 튀었다 ${prev} → ${c.zoom}`);
        prev = c.zoom;
      }
    }
  });
}

test('휠로 0.6 → 0.3 → 1.2 를 다리 양 끝과 가운데에서 굴려도 화면 밖이 안 보이고, 가운데에서는 0.3 에 닿는다', () => {
  for (const x of [12, 60, 108]) {
    const p = uv(x, 0); let c = { ...p, boost: 1 }, z = createZoom(Z.start);
    for (let i = 0; i < 60; i++) c = edgeStep(c, p, z.zoom, DT, o);
    for (let i = 0; i < 300; i++) { z = stepZoom(z, i < 85 ? 100 : 0, DT, Z, false); c = edgeStep(c, p, z.zoom, DT, o); assert.equal(viewOk(c, c.zoom), true, `넓힘 x ${x} 스텝 ${i}`); }
    assert.equal(z.target, Z.min);
    if (x === 60) assert.ok(Math.abs(c.zoom - Z.min) < 1e-3, `가운데 0.3 에 못 닿음 ${c.zoom}`);
    assert.ok(offset(c, p, c.zoom) <= cfg.camera.keep + 1e-6, `전령이 가운데 keep 몫 밖 ${offset(c, p, c.zoom)}`);
    for (let i = 0; i < 300; i++) { z = stepZoom(z, i < 60 ? -100 : 0, DT, Z, false); c = edgeStep(c, p, z.zoom, DT, o); assert.equal(viewOk(c, c.zoom), true, `좁힘 x ${x} 스텝 ${i}`); }
    assert.equal(z.target, Z.max); assert.ok(Math.abs(c.zoom - Z.max) < 1e-9);
  }
});

test('dt 0 이면 가운데·배율이 그대로다', () => {
  const p = uv(30, 2); let c = { ...uv(30, 0), boost: 1.05 };
  const r = edgeStep(c, p, Z.start, 0, o);
  assert.equal(r.u, c.u); assert.equal(r.v, c.v);
});
