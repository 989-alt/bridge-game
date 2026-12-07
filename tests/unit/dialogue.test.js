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

// Q 길게 누르기(T15). 초는 config.dialogue.skip_hold_s
import { createSkipHold, stepSkipHold } from '../../src/logic/dialogue.js';
const holdS = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')).dialogue.skip_hold_s;
// steps 스텝 동안 Q 를 누르고 있는다(첫 스텝이 눌린 순간). 일어난 스텝 번호(0부터)와 마지막 진행을 돌려준다
function hold(steps, active = true) {
  let h = createSkipHold(), fired = -1, p = 0;
  for (let i = 0; i < steps; i++) { const r = stepSkipHold(h, DT, { active, pressed: i === 0, held: true }, holdS); h = r.h; p = r.p; if (r.fire && fired < 0) fired = i; }
  return { fired, p, h };
}

test('Q 짧게 누름: 눌렀다 떼면 건너뛰지 않고 진행이 0 으로 돌아간다', () => {
  assert.ok(holdS > 0.2);
  let r = stepSkipHold(createSkipHold(), DT, { active: true, pressed: true, held: false }, holdS); // 스텝 사이에 눌렀다 뗌
  assert.equal(r.fire, false);
  r = stepSkipHold(r.h, DT, { active: true }, holdS);
  assert.deepEqual([r.fire, r.p], [false, 0]);
  const half = hold(Math.round((holdS / 2) * 60));
  assert.equal(half.fired, -1); assert.ok(half.p > 0.4 && half.p < 0.6, String(half.p));
  r = stepSkipHold(half.h, DT, { active: true }, holdS); // 반쯤 누르고 뗌
  assert.deepEqual([r.fire, r.p], [false, 0]);
});

test('Q 를 설정 시간만큼 누르면 그 스텝에 한 번만 건너뛰고, 계속 누르고 있어도 다시 일어나지 않는다', () => {
  const n = Math.round(holdS * 60), r = hold(n + 30);
  assert.equal(r.fired, n - 1);
  let h = createSkipHold(), count = 0;
  for (let i = 0; i < n * 3; i++) { const x = stepSkipHold(h, DT, { active: true, pressed: i === 0, held: true }, holdS); h = x.h; if (x.fire) count++; }
  assert.equal(count, 1);
});

test('Q: 줄이 떠 있지 않을 때 누르기 시작한 Q 는 줄이 떠도 세지 않는다(떼고 다시 눌러야)', () => {
  let h = createSkipHold();
  for (let i = 0; i < 10; i++) h = stepSkipHold(h, DT, { active: false, pressed: i === 0, held: true }, holdS).h;
  let fired = false;
  for (let i = 0; i < 120; i++) { const r = stepSkipHold(h, DT, { active: true, held: true }, holdS); h = r.h; fired ||= r.fire; }
  assert.equal(fired, false);
});
