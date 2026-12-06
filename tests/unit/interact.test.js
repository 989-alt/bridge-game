import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickTarget } from '../../src/logic/interact.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json').interact, placement = read('../../data/placement.json');
const npcs = placement.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, talk: n.talk ?? null }));
const E = npcs.find((n) => n.id === 'escort_captain'), G = npcs.find((n) => n.id === 'guard_captain');

test('설정값은 2.0 m 에서 켜고 2.4 m 에서 끈다', () => {
  assert.equal(cfg.on_m, 2.0); assert.equal(cfg.off_m, 2.4);
});

test('호위대장 1.8 m 앞에서는 켜지고 3 m 앞에서는 켜지지 않는다', () => {
  assert.equal(pickTarget(null, { x: E.x - 1.8, y: E.y }, npcs, cfg), 'escort_captain');
  assert.equal(pickTarget(null, { x: E.x - 3, y: E.y }, npcs, cfg), null);
});

test('수비대장 곁에서는 수비대장이 대상이다', () => {
  assert.equal(pickTarget(null, { x: G.x + 1, y: G.y }, npcs, cfg), 'guard_captain');
});

test('아무도 없는 자리(출발점)에서는 대상이 없다', () => {
  assert.equal(pickTarget(null, { x: 60, y: 0 }, npcs, cfg), null);
});
