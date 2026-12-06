import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput, keyDown, keyUp, blur, wheel, snapshot } from '../../src/logic/input.js';

test('포커스를 잃으면 눌린 키가 전부 떼진다. 포커스가 돌아와도 눌린 채가 아니다', () => {
  const s = createInput();
  keyDown(s, 'KeyW');
  keyDown(s, 'KeyD');
  keyDown(s, 'ShiftLeft');
  assert.equal(snapshot(s).held('move_up'), true);
  blur(s);
  let i = snapshot(s);
  assert.equal(i.held('move_up'), false);
  assert.equal(i.held('move_right'), false);
  assert.equal(i.held('run'), false);
  // 돌아온 창에 운영체제가 보내는 자동 반복은 누름이 아니다
  keyDown(s, 'KeyW', { repeat: true });
  i = snapshot(s);
  assert.equal(i.held('move_up'), false);
  assert.equal(i.pressed('move_up'), false);
  // 나중에 온 keyup 도 아무 일이 없다
  keyUp(s, 'KeyW');
  assert.equal(snapshot(s).held('move_up'), false);
});

test('반대 방향 두 키를 같이 누르면 그 축은 0 이고, 한쪽을 떼면 남은 쪽 값이다', () => {
  const s = createInput();
  keyDown(s, 'KeyW');
  keyDown(s, 'KeyS');
  let i = snapshot(s);
  assert.equal(i.axis('move_down', 'move_up'), 0);
  keyUp(s, 'KeyS');
  i = snapshot(s);
  assert.equal(i.axis('move_down', 'move_up'), 1);

  keyDown(s, 'KeyA');
  keyDown(s, 'KeyD');
  i = snapshot(s);
  assert.equal(i.axis('move_left', 'move_right'), 0);
  keyUp(s, 'KeyA');
  i = snapshot(s);
  assert.equal(i.axis('move_left', 'move_right'), 1);
  keyDown(s, 'ArrowLeft');
  keyUp(s, 'KeyD');
  i = snapshot(s);
  assert.equal(i.axis('move_left', 'move_right'), -1);
});

test('자동 반복과 연타: 누르고 있는 동안 눌린 순간은 한 번, 떼고 누르면 누른 횟수만큼', () => {
  const s = createInput();
  let count = 0;
  keyDown(s, 'Space');
  for (let f = 0; f < 30; f++) {
    keyDown(s, 'Space', { repeat: true });
    if (f === 10) keyDown(s, 'Space'); // repeat 표시 없이 다시 온 keydown 도 누른 순간이 아니다
    if (snapshot(s).pressed('advance')) count++;
  }
  assert.equal(count, 1);
  keyUp(s, 'Space');
  count = 0;
  for (let n = 0; n < 4; n++) {
    keyDown(s, 'Space');
    if (snapshot(s).pressed('advance')) count++;
    keyUp(s, 'Space');
    if (snapshot(s).pressed('advance')) count++;
  }
  assert.equal(count, 4);
});

test('시작 키 걸쇠: 시작에 쓴 키는 뗄 때까지 어떤 액션으로도 잡히지 않고, 뗐다 다시 누르면 잡힌다', () => {
  const s = createInput();
  keyDown(s, 'KeyW');
  let i = snapshot(s);
  assert.equal(i.anyPressed, true);
  i.latch();
  assert.equal(i.held('move_up'), false);
  assert.equal(i.pressed('move_up'), false);
  for (let f = 0; f < 10; f++) {
    i = snapshot(s);
    assert.equal(i.held('move_up'), false);
    assert.equal(i.axis('move_down', 'move_up'), 0);
  }
  keyUp(s, 'KeyW');
  keyDown(s, 'KeyW');
  i = snapshot(s);
  assert.equal(i.pressed('move_up'), true);
  assert.equal(i.held('move_up'), true);
});

test('시작 키 걸쇠는 걸쇠 뒤에 누른 다른 키를 막지 않는다', () => {
  const s = createInput();
  keyDown(s, 'Enter');
  snapshot(s).latch();
  keyDown(s, 'KeyD');
  const i = snapshot(s);
  assert.equal(i.held('move_right'), true);
  assert.equal(i.held('start'), false);
});

test('조합키만 누르거나 Control·Alt·Meta 를 누른 채 다른 키를 누르면 아무 키가 아니다', () => {
  const s = createInput();
  for (const c of ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltRight', 'MetaLeft', 'CapsLock', 'Tab', 'Escape', 'F1', 'F5', 'F12']) {
    keyDown(s, c);
    assert.equal(snapshot(s).anyPressed, false, c);
    keyUp(s, c);
  }
  for (const chord of ['ControlLeft', 'AltLeft', 'MetaRight']) {
    keyDown(s, chord);
    keyDown(s, 'KeyR');
    assert.equal(snapshot(s).anyPressed, false, chord);
    keyUp(s, 'KeyR');
    keyUp(s, chord);
  }
  for (const flag of ['ctrl', 'alt', 'meta']) {
    keyDown(s, 'KeyW', { [flag]: true });
    assert.equal(snapshot(s).anyPressed, false, flag);
    keyUp(s, 'KeyW');
  }
  // Shift 는 브라우저 단축키가 아니다. Shift 를 누른 채 W 는 아무 키다
  keyDown(s, 'ShiftLeft');
  keyDown(s, 'KeyW');
  assert.equal(snapshot(s).anyPressed, true);
});

test('휠이 줄 단위(deltaMode 1)로 오면 화소 단위로 맞춰 한 칸에 100 이다', () => {
  const s = createInput();
  wheel(s, 3, 1);
  assert.equal(snapshot(s).wheelDY, 100);
  wheel(s, -3, 1);
  assert.equal(snapshot(s).wheelDY, -100);
  wheel(s, 1, 2);
  assert.equal(snapshot(s).wheelDY, 100);
  wheel(s, 100, 0);
  assert.equal(snapshot(s).wheelDY, 100);
});

test('걸쇠: 스텝 사이에 눌렀다 뗀 시작 키도 그 스냅숏의 액션을 막는다', () => {
  const s = createInput();
  keyDown(s, 'KeyE');
  keyUp(s, 'KeyE');
  const i = snapshot(s);
  i.latch();
  assert.equal(i.pressed('interact'), false);
  assert.equal(i.pressed('advance'), false);
  assert.equal(i.held('interact'), false);
});

test('포커스를 잃으면 아직 소비되지 않은 눌림도 사라진다', () => {
  const s = createInput();
  keyDown(s, 'KeyE');
  blur(s);
  const i = snapshot(s);
  assert.equal(i.anyPressed, false);
  assert.equal(i.pressed('interact'), false);
});
