import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDialogue, stepDialogue } from '../../src/logic/dialogue.js';
import { createInput, keyDown, keyUp, snapshot } from '../../src/logic/input.js';
import { createFlow, stepFlow, CLOSING } from '../../src/logic/flow.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const cfg = read('../../data/config.json'), dlgs = read('../../data/dialogue.json').dialogues, placement = read('../../data/placement.json');
const lockS = cfg.dialogue.lock_s, DT = 1 / 60;
const npcs = placement.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, talk: n.talk ?? null, talkAgain: n.talk_again ?? null }));

test('넘김 잠금: 줄이 선 뒤 0.3초 안의 넘김 연타는 전부 버리고 0.3초 뒤 첫 넘김에 한 줄만 넘어간다', () => {
  let d = openDialogue('t', 9);
  for (let i = 0; i < 17; i++) { const r = stepDialogue(d, DT, lockS, { advance: true }); assert.equal(r.d.line, 1, `${i} 스텝`); d = r.d; }
  const r = stepDialogue(d, DT, lockS, { advance: true }); // 18 스텝째 = 0.3초
  assert.equal(r.d.line, 2);
  assert.equal(stepDialogue(r.d, DT, lockS, { advance: true }).d.line, 2); // 새 줄은 다시 잠긴다
});

test('넘김 잠금: 잠금은 줄이 설 때마다 새로 센다', () => {
  let d = openDialogue('t', 9);
  for (let line = 2; line <= 4; line++) {
    for (let i = 0; i < 18; i++) d = stepDialogue(d, DT, lockS, { advance: i === 17 }).d;
    assert.equal(d.line, line);
  }
});

test('누르고 있는 넘김 키는 3초를 눌러도 한 줄만 넘어간다', () => {
  const s = createInput(); let d = openDialogue('t', 9);
  for (let i = 0; i < 18; i++) d = stepDialogue(d, DT, lockS, {}).d; // 잠금이 풀린 줄
  keyDown(s, 'Space');
  for (let i = 0; i < 180; i++) {
    if (i > 0) keyDown(s, 'Space', { repeat: true }); // 자동 반복은 입력 로직이 버린다
    const snap = snapshot(s);
    d = stepDialogue(d, DT, lockS, { advance: snap.pressed('advance') }).d;
  }
  assert.equal(d.line, 2);
  keyUp(s, 'Space');
});

test('같은 스텝: 마지막 줄에서 넘김과 Q 가 함께 들어오면 한 번만 닫힌다', () => {
  const d = { ...openDialogue('t', 2), line: 2, t: 1 };
  const r = stepDialogue(d, DT, lockS, { advance: true, skip: true });
  assert.equal(r.closed, 'skip'); assert.equal(r.d.line, 2);
});

// 흐름 로직에 얹어 본 같은 스텝·닫는 대화
function sim(at = { x: 104.5, y: 3.3 }) {
  const S = { inp: createInput(), f: createFlow(npcs), player: at, steps: 0 };
  S.tick = (down = [], up = []) => {
    down.forEach((c) => keyDown(S.inp, c)); up.forEach((c) => keyUp(S.inp, c));
    S.f = stepFlow(S.f, DT, { cfg, dialogues: dlgs, npcs, player: S.player, input: snapshot(S.inp) });
    S.steps++;
  };
  S.run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) S.tick(); };
  S.tap = (code) => { S.tick([code]); S.tick([], [code]); };
  S.start = () => S.tap('Enter');
  S.until = (pred, max = 60 * 20) => { for (let i = 0; i < max && !pred(S.f); i++) S.tick(); return pred(S.f); };
  return S;
}
const openTalk = (S) => { S.start(); S.run(0.5); S.tap('KeyE'); S.until((f) => f.phase === 'show'); S.run(0.3); };
const readAll = (S) => { for (let i = 0; i < 9 && S.f.phase === 'show'; i++) { S.tap('Space'); S.run(0.35); } };

test('같은 스텝: 마지막 줄에서 넘김과 Q 가 같은 스텝이면 대화가 한 번만 닫히고 본 것으로 한 번만 친다', () => {
  const S = sim(); openTalk(S);
  for (let i = 0; i < 8; i++) { S.tap('Space'); S.run(0.35); }
  assert.equal(S.f.d.line, 9);
  S.tick(['Space', 'KeyQ']);
  assert.equal(S.f.phase, 'out'); assert.equal(S.f.talked.escort_captain, true); assert.equal(S.f.talked.guard_captain, false);
  assert.deepEqual(S.f.next, { to: 'play' });
  S.run(0.4);
  assert.equal(S.f.screen, 'play'); assert.equal(S.f.d, null); // 수비대장 대화로 건너뛰지 않는다
});

test('닫는 대화: Q 를 누르면 닫히고 end 로 간다. play 로 돌아가지 않는다', () => {
  const S = sim({ x: 104.5, y: 3.3 }); S.f = { ...S.f, talked: { escort_captain: true, guard_captain: true } };
  // 닫는 대화를 바로 연다: 둘째 대화가 닫힌 것과 같은 상태
  S.f = { ...S.f, screen: 'dialogue', phase: 'show', kind: CLOSING, who: null, d: openDialogue(CLOSING, dlgs[CLOSING].lines.length) };
  S.tick(['KeyQ']);
  assert.equal(S.f.phase, 'out'); assert.equal(S.f.next.to, 'end');
  S.run(0.4);
  assert.equal(S.f.screen, 'end'); assert.equal(S.f.ended, true);
  S.run(2);
  assert.equal(S.f.screen, 'end');
});
