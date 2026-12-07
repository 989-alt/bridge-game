import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import data from '../../src/systems/data.js';
import flow from '../../src/systems/flow.js';
import { createFlow, finishLoading, stepFlow } from '../../src/logic/flow.js';
import { createInput, keyDown, keyUp, snapshot, resetInput } from '../../src/logic/input.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const DT = 1 / 60, NEAR = { escort_captain: { x: 104.5, y: 3.3 }, guard_captain: { x: 15, y: 0 } };

function make() {
  const ctx = { cfg: read('../../data/config.json'), data: { dialogue: read('../../data/dialogue.json'), placement: read('../../data/placement.json') }, game: {} };
  const inp = createInput();
  ctx.resetAll = () => { Object.assign(ctx.game, { screen: 'title', lock: { move: false, zoom: false, faceTo: null }, cover: false }); data.reset(ctx); flow.reset(ctx); resetInput(inp); ctx.input = snapshot(inp); };
  ctx.resetAll();
  const S = { ctx, inp, n: 0, g: ctx.game };
  // 한 스텝. 같은 스텝에 뗀 키와 누른 키가 겹치면 뗀 뒤 다시 누른 것이다
  S.tick = (down = [], up = []) => { up.forEach((c) => keyUp(inp, c)); down.forEach((c) => keyDown(inp, c)); ctx.input = snapshot(inp); S.snap = ctx.input; flow.step(DT, ctx); S.n++; };
  S.run = (k) => { for (let i = 0; i < k; i++) S.tick(); };
  S.tap = (c) => { S.tick([c]); S.tick([], [c]); };
  // Q 를 skip_hold_s 동안 누르고 있다가 뗀다(T15). 마지막으로 누르고 있는 스텝에 닫히고, 그다음 스텝에 뗀다 — 예전 Q 한 번(누름 스텝에 닫힘, 다음 스텝에 뗌)과 닫힌 뒤의 스텝 수가 같다
  S.holdQ = () => { S.tick(['KeyQ']); S.run(Math.round(ctx.cfg.dialogue.skip_hold_s * 60) - 1); S.tick([], ['KeyQ']); };
  S.node = () => flow.state(ctx);
  S.line = () => S.g.flow.dialogue && S.g.flow.dialogue.line;
  S.go = (who) => Object.assign(S.g.player, NEAR[who]);
  // E 를 눌러 대화를 연다(E 스텝이 0). 돌아오는 값은 E 를 누른 스텝 번호. 끝나면 다음 스텝이 78 이다(줄 잠금이 막 풀린 때)
  S.open = (who) => { S.go(who); S.run(3); const e0 = S.n; S.tap('KeyE'); S.run(76); return e0; };
  // 넘김 한 줄. 잠금이 풀릴 때까지 누르기를 되풀이하다 줄이 바뀌거나 닫히면 멈춘다
  S.pass = () => { const l0 = S.line(); for (let i = 0; i < 60; i++) { S.tap('Space'); const d = S.g.flow.dialogue; if (!d || d.phase !== 'show' || d.line !== l0) return; } };
  // 대화를 끝까지 넘기고 어두워짐·밝아짐·0.5초 대기가 지난 뒤까지 보낸다
  S.finish = () => { while (S.g.flow.dialogue && S.g.flow.dialogue.phase === 'show') S.pass(); S.run(24 + 24 + 30); };
  return S;
}

test('전환 중: 열리는 동안(돌림·어두워짐·밝아짐) E·Q·넘김·방향 키는 전부 버리고 뒤늦게 먹지 않는다', () => {
  const S = make(); S.tap('Enter'); S.go('guard_captain'); S.run(3);
  S.tick(['KeyE']); // 0
  const press = { 5: 'KeyE', 20: 'KeyQ', 30: 'Space', 40: 'KeyE', 50: 'KeyQ', 55: 'Space' }; // 돌림(0~12), 어두워짐(12~36), 밝아짐(36~60)
  for (let k = 1; k <= 77; k++) {
    if (press[k]) S.tick([press[k]], [press[k]]); // 눌렀다 바로 뗀다
    else if (k === 58) S.tick(['KeyW']); // W 는 누른 채
    else S.tick();
  }
  const d = S.node().dialogue;
  assert.equal(d.id, 'talk_guard'); assert.equal(d.line, 1); // Q 로 닫히지도, 넘어가지도 않았다
  assert.equal(S.node().talked.guard_captain, false);
  assert.equal(S.snap.held('move_up'), false); // 전환 중에 누른 W 는 뗄 때까지 먹지 않는다
});

test('전환 중: 닫은 뒤 어두워짐·밝아짐 동안의 E 와 방향 키도 버리고 걸쇠가 전환 뒤의 걷기를 막는다', () => {
  const S = make(); S.tap('Enter'); S.open('escort_captain');
  while (S.g.flow.dialogue && S.g.flow.dialogue.phase === 'show') S.pass(); // A: 마지막 줄을 넘겨 닫는다
  S.run(10); S.tick(['KeyE', 'KeyD']); // 어두워지는 중에 E 와 D 를 누르고 그대로 있는다
  assert.equal(S.g.screen, 'dialogue');
  S.run(20); assert.equal(S.g.screen, 'play'); // 밝아지는 중
  S.tick(['KeyW']); // 밝아지는 중에 W 를 누르고 그대로 있는다
  S.run(90); // 0.5초 대기도 지났다
  assert.equal(S.snap.held('move_up'), false); assert.equal(S.snap.held('move_right'), false); // 누른 채여도 걸쇠가 풀리지 않았다
  assert.equal(S.g.screen, 'play'); assert.equal(S.node().dialogue.id, null); // 눌러 둔 E 가 새 대화를 열지 않았다
  S.tick([], ['KeyW', 'KeyD', 'KeyE']); S.tick(['KeyW']);
  assert.equal(S.snap.held('move_up'), true); // 뗐다 다시 누르면 먹는다
});

test('연 키: 대화를 연 E 를 누른 채로 있거나 바로 한 번 더 눌러도 첫 줄은 E 를 누른 뒤 1.3초(78 스텝)부터 넘어간다', () => {
  const S = make(); S.tap('Enter'); S.go('escort_captain'); S.run(3);
  S.tick(['KeyE']); // 0: 열고 그대로 누르고 있는다
  for (let k = 1; k <= 77; k++) {
    const again = [6, 40, 61, 70, 77].includes(k); // 바로 한 번 더, 어두워질 때, 밝아질 때, 밝아진 뒤 잠금 안, 잠금 끝 한 스텝 앞
    again ? S.tick(['KeyE'], ['KeyE']) : S.tick();
    assert.equal(S.line() ?? 1, 1, `${k} 스텝`);
  }
  assert.equal(S.node().dialogue.id, 'talk_escort');
  S.tick(['KeyE'], ['KeyE']); // 78
  assert.equal(S.line(), 2);
});

test('연 키: E 를 떼고 78 스텝에 다시 누르면 한 줄만 넘어간다', () => {
  const S = make(); S.tap('Enter'); S.open('guard_captain');
  S.tick(['Space']);
  assert.equal(S.line(), 2);
  S.tick([], ['Space']); S.tick(['Space']);
  assert.equal(S.line(), 2);
});

test('다시 말 걸기: 닫힌 뒤 0.5초 안의 E 는 버리고 0.5초 뒤에는 한 줄 대화가 열린다', () => {
  const S = make(); S.tap('Enter'); S.open('escort_captain');
  S.holdQ(); // c: Q 를 길게 눌러 닫는다(본 것으로 친다). 닫히는 스텝이 c, 그다음 스텝에 뗀다
  S.run(24 + 24 - 2); // 어두워짐 0.4, 밝아짐 0.4 : 밝아짐이 끝나는 스텝이 c+48 이다
  S.tick(); assert.equal(S.g.lock.move, false); // c+47... 이 스텝이 c+48 이고 잠금이 풀렸다
  S.run(28); S.tick(['KeyE']); // 대기 29 스텝째(0.48초)
  assert.equal(S.g.lock.faceTo, null); assert.equal(S.g.screen, 'play');
  S.tick([], ['KeyE']); S.tick(['KeyE']); // 대기 31 스텝째(0.5초를 넘김)
  assert.equal(typeof S.g.lock.faceTo, 'number');
  S.run(36);
  assert.equal(S.g.screen, 'dialogue');
  assert.deepEqual(S.node().dialogue, { id: 'talk_escort_again', line: 1, lineCount: 1 });
});

test('다시 말 걸기: 정확히 0.5초(30 스텝)에는 열고 한 스텝 모자라면 버린다', () => {
  for (const [wait, opens] of [[29, false], [30, true]]) {
    const S = make(); S.tap('Enter'); S.open('guard_captain');
    S.holdQ(); S.run(24 + 24 - 2);
    S.tick(); // 밝아짐이 끝난 스텝: 대기 0
    S.run(wait - 1); S.tick(['KeyE']);
    assert.equal(S.g.lock.faceTo !== null, opens, `${wait} 스텝`);
  }
});

test('순서: 수비대장을 먼저 보고 호위대장을 나중에 보면 둘째가 닫힐 때 닫는 대화가 열린다', () => {
  const S = make(); S.tap('Enter');
  S.open('guard_captain'); S.finish();
  assert.deepEqual(S.node().talked, { escort_captain: false, guard_captain: true }); assert.equal(S.g.screen, 'play');
  S.open('escort_captain'); S.pass(); // 둘째 대화를 읽다가 Q
  S.holdQ(); S.run(22);
  assert.equal(S.g.screen, 'dialogue'); assert.equal(S.g.flow.dialogue.phase, 'out');
  S.run(2);
  assert.equal(S.g.flow.dialogue.phase, 'in'); assert.equal(S.node().dialogue.id, 'closing'); assert.equal(S.node().dialogue.lineCount, 2);
  assert.deepEqual(S.node().talked, { escort_captain: true, guard_captain: true });
});

test('순서: 호위대장을 먼저 보고 수비대장을 나중에 봐도 같다. 한 줄 대화는 본 것으로 다시 세지 않는다', () => {
  const S = make(); S.tap('Enter');
  S.open('escort_captain'); S.finish();
  S.open('escort_captain'); // 한 줄 대화
  assert.equal(S.node().dialogue.id, 'talk_escort_again');
  S.pass(); S.run(24 + 24); assert.equal(S.g.screen, 'play'); // 둘 다 본 것이 아니므로 닫는 대화로 가지 않는다
  assert.deepEqual(S.node().talked, { escort_captain: true, guard_captain: false });
  S.run(30); S.open('guard_captain'); S.holdQ(); S.run(24);
  assert.equal(S.node().dialogue.id, 'closing');
  S.run(24 + 18); S.pass(); S.pass(); // 닫는 대화 두 줄
  S.run(24); assert.equal(S.g.screen, 'end'); assert.equal(S.node().scene.ended, true);
  assert.equal(S.g.lock.move, true); assert.equal(S.g.lock.zoom, true);
});

test('다시 하기: 걷는 화면과 대화 화면의 R 은 아무 일도 없고 end 에서만 먹어 title 이 된다', () => {
  const S = make(); S.tap('Enter'); S.run(3);
  S.tap('KeyR'); assert.equal(S.g.screen, 'play');
  S.open('escort_captain'); S.tap('KeyR'); assert.equal(S.g.screen, 'dialogue'); assert.equal(S.line(), 1);
  S.holdQ(); S.run(24 + 24 + 30);
  S.open('guard_captain'); S.holdQ(); S.run(24 + 24 + 18);
  assert.equal(S.node().dialogue.id, 'closing'); assert.equal(S.g.flow.dialogue.phase, 'show');
  S.tap('KeyR'); assert.equal(S.node().dialogue.id, 'closing');
  S.holdQ(); S.run(24);
  assert.equal(S.g.screen, 'end');
  S.tap('Space'); S.tap('Enter'); S.tap('KeyQ'); assert.equal(S.g.screen, 'end'); // end 에서는 R 만
  S.tap('KeyR');
  assert.equal(S.g.screen, 'title');
  assert.deepEqual(S.node().talked, { escort_captain: false, guard_captain: false }); assert.equal(S.node().scene.ended, false);
  assert.equal(S.node().dialogue.id, null); assert.equal(S.g.lock.move, true);
  assert.deepEqual([S.g.player.x, S.g.player.y], [60, 0]);
  S.tap('Enter'); assert.equal(S.g.screen, 'play'); // 다시 시작된다
});

test('불러오는 중: 눌린 키는 버리고 불러오기가 끝나도 그 키로 시작하지 않는다', () => {
  const npcs = [{ id: 'a', talk: 'x' }], inp = createInput(), cfg = read('../../data/config.json');
  const env = () => ({ cfg, dialogues: {}, npcs, player: { x: 0, y: 0 }, input: snapshot(inp) });
  let f = createFlow(npcs, 'loading');
  keyDown(inp, 'Enter');
  for (let i = 0; i < 30; i++) f = stepFlow(f, DT, env());
  assert.equal(f.screen, 'loading');
  f = finishLoading(f);
  assert.equal(f.screen, 'title');
  for (let i = 0; i < 30; i++) f = stepFlow(f, DT, env()); // Enter 는 이미 눌려 있었다
  assert.equal(f.screen, 'title');
  keyUp(inp, 'Enter'); keyDown(inp, 'Enter');
  f = stepFlow(f, DT, env());
  assert.equal(f.screen, 'play');
});

test('Q 짧게 누름(시스템): 줄이 떠 있을 때 Q 를 한 번 눌렀다 떼면 대화가 닫히지 않고, 반쯤 누르면 진행만 보이다 떼면 0 이 된다', () => {
  const S = make(); S.tap('Enter'); S.open('escort_captain');
  const hold = Math.round(S.ctx.cfg.dialogue.skip_hold_s * 60);
  S.tap('KeyQ'); S.run(30);
  assert.equal(S.g.screen, 'dialogue'); assert.equal(S.g.flow.dialogue.phase, 'show'); assert.equal(S.node().talked.escort_captain, false);
  S.tick(['KeyQ']); S.run(Math.floor(hold / 2) - 1);
  assert.ok(S.g.flow.skipHold > 0.4 && S.g.flow.skipHold < 0.6, String(S.g.flow.skipHold));
  S.tick([], ['KeyQ']);
  assert.equal(S.g.flow.skipHold, 0); assert.equal(S.g.flow.dialogue.phase, 'show');
  S.tick(['KeyQ']); S.run(hold - 2); assert.equal(S.g.flow.dialogue.phase, 'show'); // 한 스텝 모자라다
  S.tick(); assert.equal(S.g.flow.dialogue.phase, 'out'); assert.equal(S.node().talked.escort_captain, true);
});
