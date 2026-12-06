import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_MAP, isGameKey, createInput, resetInput, keyDown, keyUp, click, wheel, snapshot } from '../../src/logic/input.js';

test('INPUT_MAP 은 TDD 5.1절 표 그대로다', () => {
  assert.deepEqual(INPUT_MAP, {
    move_up: ['KeyW', 'ArrowUp'],
    move_down: ['KeyS', 'ArrowDown'],
    move_left: ['KeyA', 'ArrowLeft'],
    move_right: ['KeyD', 'ArrowRight'],
    run: ['ShiftLeft', 'ShiftRight'],
    interact: 'KeyE',
    advance: ['Space', 'KeyE'],
    skip: 'KeyQ',
    restart: 'KeyR',
    start: 'Enter',
  });
});

test('누르는 동안 held, 누른 스텝에만 pressed', () => {
  const s = createInput();
  keyDown(s, 'ArrowUp');
  let i = snapshot(s);
  assert.equal(i.held('move_up'), true);
  assert.equal(i.pressed('move_up'), true);
  assert.equal(i.held('move_down'), false);
  i = snapshot(s);
  assert.equal(i.held('move_up'), true);
  assert.equal(i.pressed('move_up'), false);
  keyUp(s, 'ArrowUp');
  i = snapshot(s);
  assert.equal(i.held('move_up'), false);
});

test('한 키가 두 액션에 걸리면 둘 다 잡힌다(E 는 interact 와 advance)', () => {
  const s = createInput();
  keyDown(s, 'KeyE');
  const i = snapshot(s);
  assert.equal(i.pressed('interact'), true);
  assert.equal(i.pressed('advance'), true);
});

test('스텝 사이에 누르고 뗀 탭도 그 스텝의 pressed 다', () => {
  const s = createInput();
  keyDown(s, 'KeyQ');
  keyUp(s, 'KeyQ');
  const i = snapshot(s);
  assert.equal(i.pressed('skip'), true);
  assert.equal(i.held('skip'), false);
  assert.equal(i.anyPressed, true);
});

test('없는 액션은 거짓이다', () => {
  const s = createInput();
  keyDown(s, 'KeyW');
  const i = snapshot(s);
  assert.equal(i.held('jump'), false);
  assert.equal(i.pressed('jump'), false);
});

test('클릭과 휠은 스텝마다 세고 비운다', () => {
  const s = createInput();
  click(s);
  click(s);
  wheel(s, -100);
  wheel(s, -100);
  let i = snapshot(s);
  assert.equal(i.clicks, 2);
  assert.equal(i.wheelDY, -200);
  i = snapshot(s);
  assert.equal(i.clicks, 0);
  assert.equal(i.wheelDY, 0);
});

test('표의 키만 기본 동작을 막을 키다', () => {
  for (const c of ['KeyW', 'ArrowDown', 'Space', 'ShiftLeft', 'KeyE', 'KeyQ', 'KeyR', 'Enter']) assert.equal(isGameKey(c), true, c);
  for (const c of ['F5', 'F12', 'Tab', 'KeyZ', 'Escape']) assert.equal(isGameKey(c), false, c);
});

test('다시 하기는 눌린 키를 잊는다. 다시 눌러야 잡힌다', () => {
  const s = createInput();
  keyDown(s, 'KeyR');
  resetInput(s);
  let i = snapshot(s);
  assert.equal(i.held('restart'), false);
  assert.equal(i.pressed('restart'), false);
  assert.equal(i.anyPressed, false);
  keyDown(s, 'KeyR', { repeat: true });
  assert.equal(snapshot(s).held('restart'), false);
  keyUp(s, 'KeyR');
  keyDown(s, 'KeyR');
  i = snapshot(s);
  assert.equal(i.pressed('restart'), true);
});
