import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDialogue, stepDialogue } from '../../src/logic/dialogue.js';

const lockS = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')).dialogue.lock_s;
const DT = 1 / 60, ADV = { advance: true };
const wait = (d, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) d = stepDialogue(d, DT, lockS, {}).d; return d; };

test('처음 줄은 1번이고 줄 수가 찍힌다', () => {
  const d = openDialogue('talk_escort', 9);
  assert.deepEqual([d.id, d.line, d.lineCount], ['talk_escort', 1, 9]);
});

test('잠금(0.3초)이 지나면 넘김 한 번에 한 줄 넘어가고 새 줄은 다시 잠긴다', () => {
  let r = stepDialogue(wait(openDialogue('t', 3), 0.3), DT, lockS, ADV);
  assert.equal(r.d.line, 2); assert.equal(r.closed, null);
  r = stepDialogue(r.d, DT, lockS, ADV);
  assert.equal(r.d.line, 2);
});

test('마지막 줄을 넘기면 end 로 닫힌다', () => {
  const r = stepDialogue(wait({ ...openDialogue('t', 2), line: 2 }, 0.3), DT, lockS, ADV);
  assert.equal(r.closed, 'end');
});

test('Q 는 잠금 안에서도 바로 닫고 skip 이다', () => {
  assert.equal(stepDialogue(openDialogue('t', 9), DT, lockS, { skip: true }).closed, 'skip');
});

test('입력이 없으면 줄은 그대로고 t 만 흐른다', () => {
  const d = wait(openDialogue('t', 9), 1);
  assert.equal(d.line, 1); assert.ok(Math.abs(d.t - 1) < 1e-9);
});
