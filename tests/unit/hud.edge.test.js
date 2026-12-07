import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHint, stepHint, hintOf, goalsDim, markerSpot } from '../../src/logic/hud.js';
import { createFlow } from '../../src/logic/flow.js';
import hud from '../../src/systems/hud.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json'), placement = read('../../data/placement.json');
const DT = 1 / 60, MORE = cfg.hint.more_s;
// h 를 초 동안 돌린다. moving 은 스텝마다 mv(i) 로 정한다.
const run = (h, sec, mv) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) h = stepHint(h, DT, { play: true, moving: mv(i) }); return h; };
const vis = (h) => hintOf(h, MORE);

test('시작한 뒤 움직이지 않고 휠만 굴리면 안내 1 이 그대로 뜬다', () => {
  // 휠은 움직임이 아니다. 로직은 움직임(moving)만 안다. 휠만 굴린 시간이 얼마가 흘러도 안내 1 이다.
  const h = run(createHint(), 60, () => false);
  assert.deepEqual(vis(h), { move: true, more: false });
});

test('처음 움직인 뒤 8초가 지나면 안내 2 가 꺼지고 다시 움직여도 켜지지 않는다', () => {
  let h = run(createHint(), 1, () => false);
  h = run(h, 1 / 60, () => true); // 이 스텝이 0 초
  assert.equal(vis(h).more, true);
  h = run(h, 7.9, () => false);
  assert.equal(vis(h).more, true, '7.9초에는 켜져 있다');
  h = run(h, 0.2, () => false);
  assert.deepEqual(vis(h), { move: false, more: false });
  h = run(h, 5, () => true); // 다시 움직인다
  assert.deepEqual(vis(h), { move: false, more: false });
});

test('움직임을 멈춘 채여도 안내 2 의 8초는 처음 움직인 때부터 센다', () => {
  let h = run(createHint(), 0.5, (i) => i === 0); // 한 스텝만 움직이고 멈춘다
  h = run(h, 7, () => false);
  assert.equal(vis(h).more, true);
  h = run(h, 1.1, () => false);
  assert.equal(vis(h).more, false);
});

test('배율 0.5, 1, 2 에서 말 걸기 표시는 대상 인물의 머리 위에 서고 배율과 같이 움직인다', () => {
  const npc = placement.npcs.find((n) => n.id === 'escort_captain'), view = (zoom) => ({ x: npc.x - 1.8, y: npc.y, zoom });
  const spot = (zoom) => {
    const v = view(zoom), vw = cfg.view.base_view_m / zoom, p = markerSpot(npc, 1.75, v, cfg.view, map), foot = markerSpot(npc, 0, v, cfg.view, map);
    return { p, foot, vw };
  };
  const up = {};
  for (const z of [0.5, 1, 2]) {
    const { p, foot } = spot(z);
    assert.ok(Math.abs(p.sx - foot.sx) < 1e-9, `${z}배 가로`);
    assert.ok(p.sy < foot.sy, `${z}배 머리가 발보다 위`);
    assert.ok(p.sy >= 0 && p.sy <= cfg.view.height_px && p.sx >= 0 && p.sx <= cfg.view.width_px, `${z}배 화면 안`);
    up[z] = foot.sy - p.sy;
  }
  assert.ok(Math.abs(up[1] / up[0.5] - 2) < 1e-6 && Math.abs(up[2] / up[1] - 2) < 1e-6, '올라간 정도가 배율에 비례한다');
});

test('초점이 움직이면 말 걸기 표시가 화면에서 반대로 움직인다', () => {
  const npc = { x: 105.5, y: 3.3 }, a = markerSpot(npc, 1.75, { x: 100, y: 0, zoom: 1 }, cfg.view, map), b = markerSpot(npc, 1.75, { x: 101, y: 0, zoom: 1 }, cfg.view, map);
  assert.ok(Math.abs(a.sx - b.sx) > 10 || Math.abs(a.sy - b.sy) > 10);
});

test('한 인물의 대화만 본 때는 그 줄만 흐려지고 둘 다 본 때는 둘 다 흐려진다', () => {
  assert.deepEqual(goalsDim({ escort_captain: true, guard_captain: false }), [true, false]);
  assert.deepEqual(goalsDim({ escort_captain: false, guard_captain: true }), [false, true]);
  assert.deepEqual(goalsDim({ escort_captain: true, guard_captain: true }), [true, true]);
});

test('다시 시작하면 목표 줄이 둘 다 또렷하다', () => {
  const f = createFlow(placement.npcs.map((n) => ({ id: n.id, talk: n.talk ?? null })));
  assert.deepEqual(goalsDim(f.talked), [false, false]);
});

test('끝까지 간 뒤 다시 시작하면 안내 1 이 다시 뜨고 안내 2 의 8초가 처음부터 다시 센다', () => {
  let h = run(createHint(), 1, () => true);
  h = run(h, 10, () => false);
  assert.deepEqual(vis(h), { move: false, more: false });
  h = createHint(); // reset
  assert.deepEqual(vis(h), { move: true, more: false });
  h = run(h, 3, () => false);
  h = run(h, 1 / 60, () => true);
  h = run(h, 7.5, () => false);
  assert.equal(vis(h).more, true, '다시 움직인 때부터 8초 안');
  h = run(h, 0.6, () => false);
  assert.equal(vis(h).more, false);
});

// 시스템을 가짜 DOM 위에서 돌린다(실제 reset·step·state 를 거친다)
function fakeEl(tag) {
  const cl = new Set(), e = { tag, hidden: false, style: {}, isConnected: true, append() {}, getClientRects: () => (e.hidden ? [] : [1]), classList: { toggle: (c, on) => (on ? cl.add(c) : cl.delete(c)), contains: (c) => cl.has(c) } };
  return e;
}
async function startHud() {
  const faces = [];
  globalThis.document = { getElementById: () => fakeEl('div'), createElement: fakeEl, fonts: { add: (f) => faces.push(f) } };
  globalThis.FontFace = class { constructor(family, src, d) { Object.assign(this, { family, src, weight: d.weight }); } async load() { return this; } }; // 글꼴 싣기(T15)
  globalThis.fetch = async () => ({ json: async () => read('../../data/ui_text.json') });
  const ctx = { cfg, data: { uiText: read('../../data/ui_text.json'), placement, map }, game: { screen: 'play', lock: { move: false }, player: { x: 60, y: 0, moving: false }, npcs: placement.npcs.map((n) => ({ ...n, talk: n.talk ?? null })), view: { x: 60, y: 0, zoom: 1 }, flow: { talked: { escort_captain: false, guard_captain: false } } } };
  hud.boot(ctx);
  await hud.load(ctx, { image: async () => {}, json: async () => ({ height_m: 1.75 }) });
  hud.init(ctx);
  hud.reset(ctx);
  ctx.faces = faces;
  return ctx;
}
const tick = (ctx, sec, moving) => { ctx.game.player.moving = moving; for (let i = 0; i < Math.round(sec / DT); i++) hud.step(DT, ctx); };

test('시스템: 끝까지 간 뒤 다시 시작하면 안내 1 이 다시 뜨고 목표가 또렷하고 안내 2 의 8초가 처음부터 센다', async () => {
  const ctx = await startHud(), node = () => hud.state(ctx);
  assert.equal(node().hint.move, true);
  tick(ctx, 0.1, true); tick(ctx, 9, false);
  ctx.game.flow.talked = { escort_captain: true, guard_captain: true }; tick(ctx, 0.1, false);
  assert.deepEqual([node().hint, node().hud.goals], [{ move: false, more: false }, [true, true]]);
  ctx.game.screen = 'title'; ctx.game.flow.talked = { escort_captain: false, guard_captain: false }; hud.reset(ctx); // 다시 하기
  assert.equal(node().hud.title, true);
  ctx.game.screen = 'play'; hud.step(DT, ctx);
  assert.deepEqual([node().hint, node().hud.goals], [{ move: true, more: false }, [false, false]]);
  tick(ctx, 0.1, true); tick(ctx, 7, false);
  assert.equal(node().hint.more, true);
  tick(ctx, 1.1, false);
  assert.equal(node().hint.more, false);
});

test('시스템: 말 걸기 표시는 걷는 화면의 잠금 없는 때 대상 곁에서만 뜬다', async () => {
  const ctx = await startHud(), g = ctx.game;
  Object.assign(g.player, { x: 103.7, y: 3.3 }); hud.step(DT, ctx);
  assert.equal(hud.state(ctx).interact.marker, true);
  g.lock.move = true; hud.step(DT, ctx);
  assert.equal(hud.state(ctx).interact.marker, false);
  g.lock.move = false; g.screen = 'dialogue'; hud.step(DT, ctx);
  assert.equal(hud.state(ctx).interact.marker, false);
});

test('시스템: 글꼴은 제목 전(load)에 가족·굵기별로 세 벌 실린다(bridge-serif 600·700, bridge-sans 500)', async () => {
  const ctx = await startHud();
  assert.deepEqual(ctx.faces.map((f) => `${f.family} ${f.weight} ${f.src}`).sort(), [
    'bridge-sans 500 url(assets/fonts/bridge-sans-medium.woff2)', 'bridge-serif 600 url(assets/fonts/bridge-serif-semibold.woff2)', 'bridge-serif 700 url(assets/fonts/bridge-serif-bold.woff2)',
  ]);
});
