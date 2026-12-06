import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkAll, checkDialogue, checkPlacement, gapCircleTo } from '../../src/logic/data-check.js';

const root = new URL('../../', import.meta.url);
const R = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const cfg = R('data/config.json');
// 작은 시험판: 걷는 범위 x 11~109 y ±3.7, 원점 60, 충돌체는 세계 좌표
const mapWith = (colliders) => ({ origin_gdd: { x: 60, y: 0 }, walk: { x: [-49, 49], y: [-3.7, 3.7] }, colliders, cells: [] });
const npc = (id, x, y, extra = {}) => ({ id, x, y, facing_deg: 0, phase: 0, ...extra });
const place = (...npcs) => ({ version: 1, npcs });
const run = (npcs, colliders = []) => checkPlacement(place(...npcs), mapWith(colliders), cfg, { dialogues: {} });

test('틈이 0.6 m 이상 0.9 m 미만이면 두 충돌체의 id 가 오류에 든다', () => {
  // NPC 반지름 0.4. 통(r 0.45) 중심까지 1.6 이면 틈은 0.75
  const barrel = { id: 'barrel_x', shape: 'circle', cx: 1.6, cy: 0, r: 0.45 };
  const errs = run([npc('n1', 60, 0)], [{ ...barrel, cx: 1.6 }]);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /틈/);
  assert.ok(errs[0].includes('n1') && errs[0].includes('barrel_x'));
  // 틈 0.5 와 0.95 는 통과
  assert.deepEqual(run([npc('n1', 60, 0)], [{ ...barrel, cx: 1.35 }]), []);
  assert.deepEqual(run([npc('n1', 60, 0)], [{ ...barrel, cx: 1.8 }]), []);
  // 돌아간 상자: 반폭 1, 가운데 (3, 0), 45 도. NPC 에서 가장 가까운 꼭짓점 (3-√2, 0) 까지 1.586 → 틈 1.186. 틈 0.75 가 되게 NPC 를 당긴다
  const box = { id: 'box_x', shape: 'box', cx: 3, cy: 0, hx: 1, hy: 1, rot_deg: 45 };
  const nx = 60 + 3 - Math.SQRT2 - 0.4 - 0.75;
  const e = run([npc('n1', nx, 0)], [box]);
  assert.ok(e.length === 1 && e[0].includes('box_x') && e[0].includes('틈'), e.join('|'));
});

test('틈: NPC 끼리와 난간 사이도 같은 규칙이다. 실제 placement.json 과 manifest.json 에는 오류가 없다', () => {
  // 두 NPC 가 1.5 m 떨어지면 틈 0.7
  const e = run([npc('a', 60, 0), npc('b', 61.5, 0)]);
  assert.ok(e.length === 1 && e[0].includes('a') && e[0].includes('b') && e[0].includes('틈'));
  // 북동 난간(y 3.7)과 NPC 사이: y 2.6 이면 틈 0.7
  const r = run([npc('a', 60, 2.6)]);
  assert.ok(r.length === 1 && r[0].includes('rail_n'));
  const real = { cfg, dialogue: R('data/dialogue.json'), placement: R('data/placement.json'), uiText: R('data/ui_text.json'), map: R('assets/map/manifest.json') };
  assert.deepEqual(checkAll(real), []);
});

test('NPC 가 충돌체와 겹치면 겹침 오류가 난다', () => {
  const e = run([npc('a', 60, 0)], [{ id: 'rock', shape: 'circle', cx: 0.5, cy: 0, r: 0.45 }]);
  assert.ok(e.some((m) => m.includes('겹침') && m.includes('rock')));
});

test('NPC 의 y 가 ±3.3 을 넘거나 두 NPC 가 0.8 m 안에 있으면 자리 오류다(자리)', () => {
  assert.ok(run([npc('a', 60, 3.31)]).some((m) => m.includes('자리 a')));
  assert.ok(run([npc('a', 60, -3.31)]).some((m) => m.includes('자리 a')));
  assert.ok(!run([npc('a', 60, 3.3)]).some((m) => m.includes('자리')));
  assert.ok(run([npc('a', 60, 0), npc('b', 60.79, 0)]).some((m) => m.includes('자리 a-b')));
  assert.ok(!run([npc('a', 60, 0), npc('b', 60.8, 0)]).some((m) => m.includes('자리')));
  const real = R('data/placement.json');
  assert.equal(real.npcs.length, 14);
  assert.ok(real.npcs.every((n) => Math.abs(n.y) <= 3.3));
});

test('말 걸 인물 둘레 2.0 m 안에 전령이 설 곳이 없으면 자리 오류다(자리)', () => {
  // 상자가 NPC 를 사방으로 감싼다: 원 여럿으로 둘레를 막는다
  const ring = [];
  for (let i = 0; i < 24; i++) ring.push({ id: `w${i}`, shape: 'circle', cx: 1.5 * Math.cos((i / 24) * 2 * Math.PI), cy: 1.5 * Math.sin((i / 24) * 2 * Math.PI) - 0, r: 0.9 });
  const e = checkPlacement(place(npc('a', 60, 0, { talk: 't' })), mapWith(ring), cfg, { dialogues: { t: {} } });
  assert.ok(e.some((m) => m.includes('말 걸 자리 a')), e.join('|'));
  assert.ok(!checkPlacement(place(npc('a', 60, 0, { talk: 't' })), mapWith([]), cfg, { dialogues: { t: {} } }).some((m) => m.includes('말 걸 자리')));
});

test('대사가 없는 컷 번호나 없는 말하는 이를 가리키면 대화 id 와 줄 번호가 오류에 든다(없는 컷)', () => {
  const d = R('data/dialogue.json');
  d.dialogues.talk_guard.lines[2].cut = 'C9';
  d.dialogues.closing.lines[1].speaker = 'nobody';
  const e = checkDialogue(d);
  assert.ok(e.some((m) => m.includes('talk_guard') && m.includes('3번째') && m.includes('없는 컷 C9')), e.join('|'));
  assert.ok(e.some((m) => m.includes('closing') && m.includes('2번째') && m.includes('없는 말하는 이 nobody')), e.join('|'));
  assert.equal(e.length, 2);
});

test('원과 상자의 틈은 상자 안이면 음수다', () => {
  assert.ok(gapCircleTo({ cx: 0, cy: 0, r: 0.4 }, { shape: 'box', cx: 0, cy: 0, hx: 1, hy: 1, rot_deg: 30 }) < 0);
});

test('필수 수치가 빠지거나 수가 아니면 형식 오류로 막는다(검수 반영)', () => {
  const real = () => ({ cfg: R('data/config.json'), dialogue: R('data/dialogue.json'), placement: R('data/placement.json'), uiText: R('data/ui_text.json'), map: R('assets/map/manifest.json') });
  let d = real();
  d.cfg.zoom = {};
  assert.ok(checkAll(d).some((m) => m.includes('zoom.start')));
  d = real();
  delete d.placement.npcs.find((n) => n.id === 'citizen_1').x;
  assert.ok(checkAll(d).some((m) => m.includes('citizen_1') && m.includes('x')));
  d = real();
  d.placement.npcs[0].y = '3.3';
  assert.ok(checkAll(d).some((m) => m.includes(d.placement.npcs[0].id) && m.includes('y')));
  d = real();
  delete d.placement.player.x;
  assert.ok(checkAll(d).some((m) => m.includes('player')));
  d = real();
  d.placement.npcs = {};
  assert.ok(checkAll(d).some((m) => m.includes('npcs')));
});
