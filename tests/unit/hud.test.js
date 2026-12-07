import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GOALS, createHint, stepHint, hintOf, goalsDim, markerSpot, fontsToLoad } from '../../src/logic/hud.js';
import { gddToPixel } from '../../src/logic/camera.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), map = read('../../assets/map/manifest.json'), text = read('../../data/ui_text.json');
const DT = 1 / 60;

test('목표 두 줄의 글은 ui_text 에 있고 호위대장 줄이 먼저다', () => {
  assert.deepEqual(GOALS.map(([, id]) => id), ['escort_captain', 'guard_captain']);
  for (const [key] of GOALS) assert.equal(typeof text[key], 'string');
});

test('시작하면 안내 1 만 뜨고 안내 2 는 없다', () => {
  assert.deepEqual(hintOf(createHint(), cfg.hint.more_s), { move: true, more: false });
});

test('움직이면 안내 1 이 꺼지고 안내 2 가 켜진다', () => {
  const h = stepHint(createHint(), DT, { play: true, moving: true });
  assert.deepEqual(hintOf(h, cfg.hint.more_s), { move: false, more: true });
});

test('걷는 화면이 아니면 움직임으로 치지 않는다', () => {
  const h = stepHint(createHint(), DT, { play: false, moving: true });
  assert.deepEqual(hintOf(h, cfg.hint.more_s), { move: true, more: false });
});

test('말 걸기 표시는 대상의 발밑에서 키만큼 위, 같은 가로 자리에 선다', () => {
  const view = { x: 60, y: 0, zoom: 1 }, npc = { x: 62, y: 1 };
  const foot = gddToPixel(npc.x, npc.y, view, cfg.view.base_view_m, cfg.view, map.camera, map.origin_gdd), head = markerSpot(npc, 1.75, view, cfg.view, map);
  assert.ok(Math.abs(head.sx - foot.sx) < 1e-9);
  // 화면 위로 올라간 정도 = 키 × cos(내려봄 55도) × 화소 비율
  assert.ok(Math.abs(foot.sy - head.sy - 1.75 * Math.cos((55 * Math.PI) / 180) * (cfg.view.width_px / cfg.view.base_view_m)) < 0.5);
});

test('글꼴이 null 이면 읽을 것이 없고, 있으면 그것만 읽는다', () => {
  // config 는 가족마다 굵기별 파일 목록이다(T15): serif = 마루 부리 SemiBold·Bold, sans = Pretendard Medium
  assert.deepEqual(fontsToLoad(cfg.fonts).map((f) => [f.family, f.url.map((u) => u.weight)]), [['bridge-serif', [600, 700]], ['bridge-sans', [500]]]);
  assert.deepEqual(fontsToLoad({ serif: 'assets/fonts/a.woff2', sans: null }), [{ key: 'serif', family: 'bridge-serif', url: 'assets/fonts/a.woff2' }]);
  assert.deepEqual(fontsToLoad(undefined), []);
});

test('목표 줄은 처음에 모두 또렷하다', () => {
  assert.deepEqual(goalsDim({ escort_captain: false, guard_captain: false }), [false, false]);
});
