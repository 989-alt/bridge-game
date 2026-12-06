import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeNodes } from '../../src/logic/nodes.js';

test('두 시스템이 같은 노드에 다른 키를 내면 뒤 시스템의 키가 덧붙는다', () => {
  const out = mergeNodes([{ app: { screen: 'play', errors: 0 } }, { app: { fade: 0.5 }, player: { x: 60 } }]);
  assert.deepEqual(out, { app: { screen: 'play', errors: 0, fade: 0.5 }, player: { x: 60 } });
});

test('덧붙일 때 같은 키는 뒤 값이 이기고 배열과 null 은 통째로 바뀐다', () => {
  const out = mergeNodes([
    { a: { k: 1, list: [1, 2, 3], obj: { p: 1, q: 2 }, gone: { x: 1 } } },
    { a: { k: 2, list: [9], obj: { q: 3 }, gone: null } },
  ]);
  assert.deepEqual(out, { a: { k: 2, list: [9], obj: { p: 1, q: 3 }, gone: null } });
  const back = mergeNodes([{ a: { v: null } }, { a: { v: { x: 1 } } }]);
  assert.deepEqual(back, { a: { v: { x: 1 } } });
});

test('덧붙여도 시스템이 낸 객체는 바뀌지 않고, 빈 state 는 건너뛴다', () => {
  const first = { app: { errors: 0, deep: { a: 1 } } }, second = { app: { deep: { b: 2 } } };
  const out = mergeNodes([first, undefined, null, second, {}]);
  assert.deepEqual(out, { app: { errors: 0, deep: { a: 1, b: 2 } } });
  assert.deepEqual(first, { app: { errors: 0, deep: { a: 1 } } });
  assert.deepEqual(second, { app: { deep: { b: 2 } } });
});
