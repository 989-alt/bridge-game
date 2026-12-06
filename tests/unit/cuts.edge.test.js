import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCuts, stepCuts, cutView, GROW_S } from '../../src/logic/cuts.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json').dialogue, dlg = read('../../data/dialogue.json');
const DT = 1 / 60;
const run = (s, cut, steps) => { for (let i = 0; i < steps; i++) s = stepCuts(s, cut, DT); return s; };

test('같은 컷을 쓰는 이어진 두 줄(talk_guard 3·4번째)에서는 겹침이 다시 일어나지 않고 커짐이 이어진다', () => {
  const lines = dlg.dialogues.talk_guard.lines;
  assert.equal(lines[2].cut, lines[3].cut);
  // 3번째 줄을 1초 보고 4번째 줄로 넘긴다. 컷 id 만 보므로 줄이 바뀐 것은 모른다
  let s = run(stepCuts(createCuts(), lines[1].cut, DT), lines[1].cut, 60);
  s = run(stepCuts(s, lines[2].cut, DT), lines[2].cut, 60);
  const at3 = cutView(s, cfg);
  s = stepCuts(s, lines[3].cut, DT);
  const at4 = cutView(s, cfg);
  assert.deepEqual([at4.a, at4.b, at4.mix, at4.top], [null, lines[3].cut, 1, lines[3].cut]);
  assert.ok(at4.growB > at3.growB, '커짐이 처음으로 돌아가지 않고 이어진다');
  assert.ok(at4.growB - at3.growB < cfg.cut_grow / (GROW_S * 60) + 1e-12);
});

test('겹침 도중 Q 로 대화가 닫히면 겹침 상태가 남지 않고, 다음 대화의 첫 컷은 앞 컷과 섞이지 않는다', () => {
  let s = run(stepCuts(createCuts(), 'C1', DT), 'C1', 60);
  s = run(stepCuts(s, 'C3', DT), 'C3', 5); // 0.25초 겹침의 도중
  assert.ok(cutView(s, cfg).mix < 1);
  s = stepCuts(s, null, DT); // 닫힘
  assert.deepEqual(s, createCuts());
  const v = cutView(stepCuts(s, 'C2', DT), cfg);
  assert.deepEqual([v.a, v.b, v.mix, v.growB, v.top], [null, 'C2', 1, 0, 'C2']);
});

test('한 컷이 오래 떠 있으면 커짐이 cut_grow(3%)에서 멈추고, 컷이 바뀌면 0 에서 다시 시작한다', () => {
  let s = run(stepCuts(createCuts(), 'C1', DT), 'C1', 60 * 60);
  assert.equal(cutView(s, cfg).growB, cfg.cut_grow);
  s = run(s, 'C1', 600);
  assert.equal(cutView(s, cfg).growB, cfg.cut_grow);
  s = stepCuts(s, 'C2', DT);
  const v = cutView(s, cfg);
  assert.equal(v.growB, 0);
  assert.equal(v.growA, cfg.cut_grow);
});
