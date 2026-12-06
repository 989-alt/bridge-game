import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickTarget } from '../../src/logic/interact.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json').interact, placement = read('../../data/placement.json');
const npcs = placement.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, talk: n.talk ?? null }));
const E = npcs.find((n) => n.id === 'escort_captain');
const at = (d) => ({ x: E.x - d, y: E.y });

test('경계: 밖에서 2.2 m 로 들어오면 꺼진 채다', () => {
  let t = null;
  for (const d of [3, 2.6, 2.4, 2.2]) t = pickTarget(t, at(d), npcs, cfg);
  assert.equal(t, null);
});

test('경계: 안에서 2.2 m 로 나가면 켜진 채고 2.4 m 를 넘으면 꺼진다', () => {
  let t = null;
  for (const d of [1.5, 2.0, 2.2, 2.39]) { t = pickTarget(t, at(d), npcs, cfg); assert.equal(t, 'escort_captain', `${d} m`); }
  assert.equal(pickTarget(t, at(2.41), npcs, cfg), null);
});

test('경계: 2.0 m 에 닿으면 켜지고 2.0 m 를 살짝 넘으면 켜지지 않는다', () => {
  assert.equal(pickTarget(null, at(2.0), npcs, cfg), 'escort_captain');
  assert.equal(pickTarget(null, at(2.01), npcs, cfg), null);
});

test('경계: 꺼진 뒤 2.2 m 에서 다시 서성여도 2.0 m 안으로 들어와야 켜진다', () => {
  let t = 'escort_captain';
  t = pickTarget(t, at(2.5), npcs, cfg);
  t = pickTarget(t, at(2.2), npcs, cfg);
  assert.equal(t, null);
  t = pickTarget(t, at(1.9), npcs, cfg);
  assert.equal(t, 'escort_captain');
});

test('경계: 병사·시민·주민은 바로 곁에 서도 대상이 되지 않는다', () => {
  for (const n of npcs.filter((x) => !x.talk)) assert.equal(pickTarget(null, { x: n.x, y: n.y }, npcs, cfg), null, n.id);
});

test('경계: 말 걸 수 있는 인물이 둘 다 안이면 가까운 쪽이 대상이다', () => {
  const two = [{ id: 'a', x: 0, y: 0, talk: 'x' }, { id: 'b', x: 1.5, y: 0, talk: 'y' }];
  assert.equal(pickTarget(null, { x: 1, y: 0 }, two, cfg), 'b');
});
