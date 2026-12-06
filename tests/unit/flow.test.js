import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import data from '../../src/systems/data.js';
import flow from '../../src/systems/flow.js';
import { createInput, keyDown, keyUp, snapshot } from '../../src/logic/input.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const DT = 1 / 60;

// 시스템 두 개(data, flow)만 꽂은 가짜 ctx. 핵의 resetAll 과 같은 순서다.
function make() {
  const ctx = { cfg: read('../../data/config.json'), data: { dialogue: read('../../data/dialogue.json'), placement: read('../../data/placement.json') }, game: {} };
  const inp = createInput();
  ctx.resetAll = () => { Object.assign(ctx.game, { screen: 'title', lock: { move: false, zoom: false, faceTo: null }, cover: false }); data.reset(ctx); flow.reset(ctx); ctx.input = snapshot(inp); };
  ctx.resetAll();
  const S = { ctx, inp, n: 0 };
  S.tick = (down = [], up = []) => { down.forEach((c) => keyDown(inp, c)); up.forEach((c) => keyUp(inp, c)); ctx.input = snapshot(inp); flow.step(DT, ctx); S.n++; };
  S.run = (k) => { for (let i = 0; i < k; i++) S.tick(); };
  S.tap = (c) => { S.tick([c]); S.tick([], [c]); };
  S.node = () => flow.state(ctx);
  return S;
}

test('제목에서는 이동과 휠이 잠기고 아무 키(Enter)를 누르면 바로 play 가 풀린다', () => {
  const S = make(), g = S.ctx.game;
  assert.equal(g.screen, 'title'); assert.equal(g.lock.move, true); assert.equal(g.lock.zoom, true);
  S.run(10); assert.equal(g.screen, 'title');
  S.tap('Enter');
  assert.equal(g.screen, 'play'); assert.equal(g.lock.move, false); assert.equal(g.lock.zoom, false); assert.equal(g.lock.faceTo, null);
});

test('시작 직후 노드: 대상 없음, 대화 없음, 본 사람 없음, 끝 아님', () => {
  const S = make(); S.tap('Enter'); S.run(30);
  assert.deepEqual(S.node(), { interact: { target: null }, dialogue: { id: null, line: 0, lineCount: 0 }, talked: { escort_captain: false, guard_captain: false }, scene: { ended: false } });
});

test('걷다가 E: 0.2초 돌고 0.4초 어두워진 뒤(36 스텝) dialogue 가 되고 1번째 줄이 서며 0.4초 밝아진다', () => {
  const S = make(), g = S.ctx.game;
  S.tap('Enter'); S.run(10);
  Object.assign(g.player, { x: 104.5, y: 3.3 }); S.tick(); // 호위대장 1 m 앞
  assert.equal(S.node().interact.target, 'escort_captain');
  const e0 = S.n; S.tick(['KeyE']); // 눌린 스텝이 0
  assert.equal(g.lock.move, true); assert.ok(Math.abs(g.lock.faceTo) < 1e-6, `상대 쪽 각 ${g.lock.faceTo}`); // 같은 y 에서 +x 쪽
  S.tick([], ['KeyE']);
  while (S.n < e0 + 36) S.tick(); // 마지막으로 돈 스텝이 35
  assert.equal(g.screen, 'play');
  S.tick(); // 36 스텝(0.6초)
  assert.equal(g.screen, 'dialogue');
  assert.deepEqual(S.node().dialogue, { id: 'talk_escort', line: 1, lineCount: 9 });
  assert.equal(g.flow.fade, 1);
  while (S.n < e0 + 61) S.tick(); // 60 스텝(1.0초)
  assert.ok(g.flow.fade < 1e-6);
});

test('마지막 줄을 넘기면 talked 가 바로 참이고 0.4초 뒤 play, 그 뒤 0.5초가 지나야 다시 말을 건다', () => {
  const S = make(), g = S.ctx.game;
  S.tap('Enter'); Object.assign(g.player, { x: 104.5, y: 3.3 }); S.run(5);
  S.tap('KeyE'); S.run(76); // 다음 스텝이 78
  for (let i = 0; i < 8; i++) { S.tap('Space'); S.run(16); }
  assert.equal(S.node().dialogue.line, 9);
  S.tap('Space');
  assert.equal(S.node().talked.escort_captain, true); assert.equal(g.screen, 'dialogue');
  S.run(22); assert.equal(g.screen, 'dialogue'); S.run(2); assert.equal(g.screen, 'play');
  assert.deepEqual(S.node().dialogue, { id: null, line: 0, lineCount: 0 }); assert.equal(g.flow.dialogue, null);
  assert.equal(g.lock.move, true); // 밝아지는 동안은 아직 잠겨 있다
  S.run(24); assert.equal(g.lock.move, false);
});
