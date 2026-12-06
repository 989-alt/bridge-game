import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickLights } from '../../src/logic/lights.js';

const map = JSON.parse(fs.readFileSync(new URL('../../assets/map/manifest.json', import.meta.url), 'utf8'));
const pick = (X, Y) => pickLights(map.lights, map.light_groups, X, Y);
const ids = (r, g) => r[g].map((l) => l.id);

test('묶음 여섯 개가 모두 나오고 화로 묶음은 하나씩, 달은 하나다', () => {
  const r = pick(-30, 0);
  assert.deepEqual(Object.keys(r), map.light_groups);
  for (const g of ['fire0', 'fire1', 'fire2', 'fire3', 'moon']) assert.equal(r[g].length, 1, g);
  assert.equal(r.torch.length, 2);
});

test('초점이 한쪽 끝에 있으면 fire0 은 그 끝의 화로다', () => {
  assert.deepEqual(ids(pick(-45, 0), 'fire0'), ['brazier_0']);
  assert.deepEqual(ids(pick(45, 0), 'fire0'), ['brazier_4']);
  assert.deepEqual(ids(pick(45, 0), 'fire2'), ['brazier_2']);
});
