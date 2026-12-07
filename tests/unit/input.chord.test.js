// T11: Control·Alt·Meta 와 함께 누른 키(TDD 5.3절). 재생 도구는 조합키를 못 누르므로 이 경우는 전부 여기서 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import data from '../../src/systems/data.js';
import flow from '../../src/systems/flow.js';
import player from '../../src/systems/player.js';
import { createInput, keyDown, keyUp, blur, snapshot, resetInput } from '../../src/logic/input.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const DT = 1 / 60;
// 조합키를 두 가지로 보낸다: 사건의 눌림 표시만(키 자체는 이 창에 안 왔다), 조합키가 먼저 눌려 있음
const CHORDS = [
  { name: 'ctrl 표시', down: (s, c) => keyDown(s, c, { ctrl: true }) },
  { name: 'alt 표시', down: (s, c) => keyDown(s, c, { alt: true }) },
  { name: 'meta 표시', down: (s, c) => keyDown(s, c, { meta: true }) },
  { name: 'ControlLeft', key: 'ControlLeft' },
  { name: 'AltLeft', key: 'AltLeft' },
  { name: 'MetaRight', key: 'MetaRight' },
];
// 조합키를 누른 채 code 를 누른다. 조합키를 놓는 법은 let()
function chordDown(s, ch, code) {
  if (ch.key) { keyDown(s, ch.key); keyDown(s, code); } else ch.down(s, code);
}
const chordUp = (s, ch) => { if (ch.key) keyUp(s, ch.key); };

test('조합키 방향: Control·Alt·Meta 와 함께 누른 A 는 조합키만 떼고 A 를 유지해도 이동이 아니고, 떼고 다시 누르면 잡힌다', () => {
  for (const ch of CHORDS) {
    const s = createInput();
    chordDown(s, ch, 'KeyA');
    let i = snapshot(s);
    assert.equal(i.held('move_left'), false, ch.name); assert.equal(i.pressed('move_left'), false, ch.name); assert.equal(i.anyPressed, false, ch.name);
    chordUp(s, ch); // Meta 를 떼면 A 도 뗀 것이 되므로, Meta 는 A 가 다시 와야 한다(늦은 keydown 은 아래에서 본다)
    for (let k = 0; k < 10; k++) {
      i = snapshot(s);
      assert.equal(i.held('move_left'), false, `${ch.name} ${k}`); assert.equal(i.pressed('move_left'), false, `${ch.name} ${k}`); assert.equal(i.anyPressed, false, `${ch.name} ${k}`);
      keyDown(s, 'KeyA', { repeat: true }); // 운영체제의 자동 반복은 새 누름이 아니다
    }
    keyUp(s, 'KeyA'); keyDown(s, 'KeyA');
    i = snapshot(s);
    assert.equal(i.pressed('move_left'), true, ch.name); assert.equal(i.held('move_left'), true, ch.name);
  }
});

test('단축키: Control·Alt·Meta 와 함께 누른 E·Space·Q·R·Enter·W 는 어떤 액션도 아니다', () => {
  const pairs = { KeyE: 'interact', Space: 'advance', KeyQ: 'skip', KeyR: 'restart', Enter: 'start', KeyW: 'move_up' };
  for (const ch of CHORDS) {
    for (const [code, action] of Object.entries(pairs)) {
      const s = createInput();
      chordDown(s, ch, code);
      let i = snapshot(s);
      assert.equal(i.pressed(action), false, `${ch.name}+${code}`); assert.equal(i.held(action), false, `${ch.name}+${code}`); assert.equal(i.anyPressed, false, `${ch.name}+${code}`);
      if (code === 'KeyE') assert.equal(i.pressed('advance'), false);
      // 스텝 사이에 눌렀다 뗀 조합 탭도 눌린 순간이 아니다
      keyUp(s, code); chordUp(s, ch);
      chordDown(s, ch, code); keyUp(s, code);
      i = snapshot(s);
      assert.equal(i.pressed(action), false, `${ch.name}+${code} 탭`); assert.equal(i.anyPressed, false, `${ch.name}+${code} 탭`);
    }
  }
});

test('단축키: 제목에서 Control+Enter 로 시작되지 않고 끝 화면에서 Control+R 로 다시 하기가 되지 않는다', async () => {
  const S = make(); await S.ready;
  S.tickWith(() => keyDown(S.inp, 'Enter', { ctrl: true })); S.tickWith(() => keyUp(S.inp, 'Enter'));
  S.tickWith(() => { keyDown(S.inp, 'ControlLeft'); keyDown(S.inp, 'Enter'); }); S.tickWith(() => { keyUp(S.inp, 'Enter'); keyUp(S.inp, 'ControlLeft'); });
  assert.equal(S.g.screen, 'title');
  S.tap('Enter'); assert.equal(S.g.screen, 'play');
  // 끝 화면까지 간다: 두 대화를 Q 로 닫고 닫는 대화도 Q
  S.run(3); S.open('escort_captain'); S.holdQ(); S.run(24 + 24 + 30);
  S.open('guard_captain'); S.holdQ(); S.run(24 + 24 + 18);
  assert.equal(S.flowNode().dialogue.id, 'closing');
  S.holdQ(); S.run(24);
  assert.equal(S.g.screen, 'end');
  S.tickWith(() => keyDown(S.inp, 'KeyR', { ctrl: true })); S.tickWith(() => keyUp(S.inp, 'KeyR'));
  S.tickWith(() => { keyDown(S.inp, 'ControlRight'); keyDown(S.inp, 'KeyR'); keyUp(S.inp, 'KeyR'); keyUp(S.inp, 'ControlRight'); });
  assert.equal(S.g.screen, 'end');
  S.tap('KeyR'); assert.equal(S.g.screen, 'title');
});

test('Shift 와 방향: Shift 를 누른 채 A 는 뛰기와 왼쪽이고 아무 키다', () => {
  const s = createInput();
  keyDown(s, 'ShiftLeft'); keyDown(s, 'KeyA');
  const i = snapshot(s);
  assert.equal(i.held('run'), true); assert.equal(i.held('move_left'), true); assert.equal(i.pressed('move_left'), true); assert.equal(i.anyPressed, true);
});

test('먼저 누른 W 는 Control 을 눌러도 그대로 잡히고, Control 을 누른 뒤 누른 D 만 무시된다', () => {
  for (const ch of ['ControlLeft', 'AltRight', 'MetaLeft']) {
    const s = createInput();
    keyDown(s, 'KeyW');
    snapshot(s);
    keyDown(s, ch, { ctrl: ch.startsWith('Control'), alt: ch.startsWith('Alt'), meta: ch.startsWith('Meta') });
    keyDown(s, 'KeyD', { ctrl: ch.startsWith('Control'), alt: ch.startsWith('Alt'), meta: ch.startsWith('Meta') });
    for (let k = 0; k < 5; k++) {
      const i = snapshot(s);
      assert.equal(i.held('move_up'), true, ch); assert.equal(i.held('move_right'), false, ch);
    }
  }
});

test('Meta 를 떼면 눌린 키가 전부 떼진다. 늦게 온 keyup 은 아무 일이 없고, 새로 누르면 잡힌다', () => {
  for (const meta of ['MetaLeft', 'MetaRight']) {
    const s = createInput();
    keyDown(s, 'KeyW'); snapshot(s);
    keyDown(s, meta, { meta: true }); keyDown(s, 'KeyA', { meta: true });
    assert.equal(snapshot(s).held('move_up'), true, meta);
    keyUp(s, meta); // A·W 의 keyup 은 오지 않는다
    for (let k = 0; k < 5; k++) {
      const i = snapshot(s);
      assert.equal(i.held('move_up'), false, meta); assert.equal(i.held('move_left'), false, meta);
    }
    keyUp(s, 'KeyA'); keyUp(s, 'KeyW'); // 늦게 온 keyup
    let i = snapshot(s);
    assert.equal(i.held('move_up'), false); assert.equal(i.held('move_left'), false); assert.equal(i.anyPressed, false);
    keyDown(s, 'KeyA');
    i = snapshot(s);
    assert.equal(i.pressed('move_left'), true, meta); assert.equal(i.held('move_left'), true, meta);
  }
});

test('포커스와 조합키: Control+A 를 누른 채 포커스를 잃으면 전부 떼지고, 돌아와 A 를 새로 누르면 잡힌다', () => {
  const s = createInput();
  keyDown(s, 'ControlLeft'); keyDown(s, 'KeyA');
  assert.equal(snapshot(s).held('move_left'), false);
  blur(s);
  let i = snapshot(s);
  assert.equal(i.held('move_left'), false);
  keyDown(s, 'KeyA');
  i = snapshot(s);
  assert.equal(i.held('move_left'), true); assert.equal(i.pressed('move_left'), true);
});

// flow.edge.test.js 의 make() 꼴에 전령 시스템을 더했다(이동이 실제로 막히는지 x·y 로 본다)
function make() {
  const ctx = { cfg: read('../../data/config.json'), data: { dialogue: read('../../data/dialogue.json'), placement: read('../../data/placement.json'), map: read('../../assets/map/manifest.json') }, game: {} };
  const inp = createInput();
  // 전령 시스템은 동작 길이만 GLB 에서 읽는다. 이동 시험에는 위상만 바뀌므로 1 초짜리 가짜 동작을 준다
  const char = read('../../assets/chars/messenger/char.json'), clip = (name) => ({ name, tracks: [{ times: [0, 1] }] });
  const loader = { json: async () => char, glb: async () => ({ animations: [clip('Walk'), clip('Run')] }) };
  ctx.resetAll = () => {
    Object.assign(ctx.game, { screen: 'title', lock: { move: false, zoom: false, faceTo: null }, cover: false });
    data.reset(ctx); flow.reset(ctx); player.reset(ctx); resetInput(inp); ctx.input = snapshot(inp);
  };
  const S = { ctx, inp, g: ctx.game };
  S.ready = player.load(ctx, loader).then(() => ctx.resetAll());
  S.tickWith = (fn = () => {}) => { fn(); ctx.input = snapshot(inp); S.snap = ctx.input; flow.step(DT, ctx); player.step(DT, ctx); };
  S.tick = (down = [], up = []) => S.tickWith(() => { up.forEach((c) => keyUp(inp, c)); down.forEach((c) => keyDown(inp, c)); });
  S.run = (k) => { for (let i = 0; i < k; i++) S.tick(); };
  S.tap = (c) => { S.tick([c]); S.tick([], [c]); };
  S.holdQ = () => { S.tick(['KeyQ']); S.run(Math.round(ctx.cfg.dialogue.skip_hold_s * 60) - 1); S.tick([], ['KeyQ']); }; // Q 길게 누르기(T15)
  S.flowNode = () => flow.state(ctx);
  // 전령 시스템이 자리를 들고 있어 전령을 옮길 수 없다. 대신 말 걸 대상을 전령 곁(1.2 m)에 두고, 나머지는 배치 자리로 돌린다
  const home = ctx.data.placement.npcs;
  S.go = (who) => S.g.npcs.forEach((n, i) => Object.assign(n, n.id === who ? { x: S.g.player.x - 1.2, y: S.g.player.y } : { x: home[i].x, y: home[i].y }));
  S.open = (who) => { S.go(who); S.run(3); S.tap('KeyE'); S.run(76); };
  return S;
}

test('전환 중 조합키: 대화를 닫은 뒤 밝아짐 중 Control+A, Control 만 떼고 A 유지 → play 뒤 60스텝 동안 전령이 서 있다', async () => {
  const S = make(); await S.ready;
  S.tap('Enter'); S.run(3);
  S.open('guard_captain');
  assert.equal(S.g.screen, 'dialogue');
  S.holdQ(); // 닫는다: 어두워짐 0.4초 뒤 play, 이어서 밝아짐 0.4초
  let k = 0;
  while (S.g.screen !== 'play' && k++ < 60) S.tick();
  assert.equal(S.g.screen, 'play'); assert.equal(S.g.flow.dialogue, null);
  S.run(5); // 밝아짐 중
  S.tickWith(() => { keyDown(S.inp, 'ControlLeft'); keyDown(S.inp, 'KeyA', { ctrl: true }); });
  S.tick([], ['ControlLeft']); // Control 만 뗀다. A 는 계속 누르고 있다
  k = 0;
  while (S.g.lock.move && k++ < 60) S.tick(); // 전환이 끝나 이동 잠금이 풀릴 때까지
  assert.equal(S.g.lock.move, false);
  const x0 = S.g.player.x, y0 = S.g.player.y;
  for (let i = 0; i < 60; i++) {
    S.tick();
    assert.ok(Math.abs(S.g.player.x - x0) <= 0.001 && Math.abs(S.g.player.y - y0) <= 0.001, `스텝 ${i}`);
  }
  S.tick([], ['KeyA']); S.tick(['KeyA']); S.run(10);
  assert.ok(Math.hypot(S.g.player.x - x0, S.g.player.y - y0) > 0.05); // 떼고 다시 누르면 움직인다
});
