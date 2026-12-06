import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCuts, stepCuts, cutView, growOf, GROW_S } from '../../src/logic/cuts.js';

const cfg = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')).dialogue;
const DT = 1 / 60;
const run = (s, cut, steps) => { for (let i = 0; i < steps; i++) s = stepCuts(s, cut, DT); return s; };

test('대화가 없으면 그릴 컷이 없다', () => {
  const v = cutView(createCuts(), cfg);
  assert.equal(v.b, null);
  assert.equal(v.top, null);
});

test('대화의 첫 컷은 겹치지 않고 바로 다 진하다', () => {
  const v = cutView(stepCuts(createCuts(), 'C1', DT), cfg);
  assert.deepEqual([v.a, v.b, v.mix, v.top], [null, 'C1', 1, 'C1']);
});

test('컷이 바뀌면 cut_cross_s 동안 앞 컷 위로 겹쳐 오고, 반을 넘으면 지금 컷이 더 진하다', () => {
  let s = run(stepCuts(createCuts(), 'C1', DT), 'C1', 60);
  s = stepCuts(s, 'C3', DT);
  let v = cutView(s, cfg);
  assert.deepEqual([v.a, v.b, v.mix, v.top], ['C1', 'C3', 0, 'C1']);
  s = run(s, 'C3', Math.round((cfg.cut_cross_s / 2) * 60) + 1);
  v = cutView(s, cfg);
  assert.ok(v.mix > 0.5 && v.mix < 1);
  assert.equal(v.top, 'C3');
  s = run(s, 'C3', 60);
  v = cutView(s, cfg);
  assert.deepEqual([v.a, v.mix, v.top], [null, 1, 'C3']);
});

test('겹치는 동안 앞 컷도 떠 있던 만큼에서 이어 커진다', () => {
  let s = run(stepCuts(createCuts(), 'C1', DT), 'C1', 120);
  const before = cutView(s, cfg).growB;
  s = stepCuts(s, 'C2', DT);
  assert.equal(cutView(s, cfg).growA, before);
  assert.ok(cutView(stepCuts(s, 'C2', DT), cfg).growA > before);
});

test('커짐 비율은 0 에서 시작해 GROW_S 초에 cut_grow 가 된다', () => {
  assert.equal(growOf(0, cfg.cut_grow), 0);
  assert.ok(Math.abs(growOf(GROW_S / 2, cfg.cut_grow) - cfg.cut_grow / 2) < 1e-12);
  assert.equal(growOf(GROW_S, cfg.cut_grow), cfg.cut_grow);
});
