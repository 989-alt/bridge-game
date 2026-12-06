import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickLights } from '../../src/logic/lights.js';

const map = JSON.parse(fs.readFileSync(new URL('../../assets/map/manifest.json', import.meta.url), 'utf8'));
const ids = (r, g) => r[g].map((l) => l.id);

test('두 화로 한가운데(동률)에서는 id 가 앞선 광원을 고르고, 움직였다 돌아와도 같다', () => {
  // fire0 의 두 화로는 세계 X -40 과 40, 둘 다 Y 4.3 이다. X 0 에서 거리가 정확히 같다.
  const at = (X) => ids(pickLights(map.lights, map.light_groups, X, 0), 'fire0');
  assert.deepEqual(at(0), ['brazier_0']);
  assert.deepEqual(ids(pickLights([...map.lights].reverse(), map.light_groups, 0, 0), 'fire0'), ['brazier_0'], '목록 순서와 상관없다');
  assert.deepEqual(at(1e-3), ['brazier_4']);
  assert.deepEqual(at(0), ['brazier_0'], '돌아오면 다시 앞선 쪽');
  assert.deepEqual(at(-1e-3), ['brazier_0']);
  for (let i = 0; i < 5; i++) assert.deepEqual(at(0), ['brazier_0']);
});

test('횃불 넷 가운데 가까운 끝의 두 개가 한 쌍으로 뽑힌다', () => {
  const at = (X, Y) => ids(pickLights(map.lights, map.light_groups, X, Y), 'torch').sort();
  assert.deepEqual(at(-30, 0), ['torch_0', 'torch_1']);
  assert.deepEqual(at(30, 0), ['torch_2', 'torch_3']);
  // 한가운데에서 한쪽 줄(Y -3)에 붙어도 양 끝에서 하나씩 뽑히지 않는다
  assert.deepEqual(at(0, -3), ['torch_0', 'torch_1']);
  assert.deepEqual(at(0, 3), ['torch_0', 'torch_1']);
  assert.deepEqual(at(10, 3), ['torch_2', 'torch_3']);
});
