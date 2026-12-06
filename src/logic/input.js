// 입력 로직(순수). 액션과 키의 표, 눌림 상태, 눌린 순간, 시작 키 걸쇠, 휠 값 맞추기. TDD 5절.
// three 와 DOM 을 읽지 않는다. 창의 사건은 systems/input.js 가 event.code 로 넘긴다.

// 표는 TDD 5.1절 그대로다. 재생 도구에도 이 표를 넘긴다. 이름과 키를 바꾸지 않는다(계약의 금지 행동 change_input_map).
export const INPUT_MAP = {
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
};

const codesOf = (action) => [].concat(INPUT_MAP[action] ?? []);
const GAME_KEYS = new Set(Object.keys(INPUT_MAP).flatMap(codesOf));
// 아무 키 시작으로 치지 않는 것(TDD 5.3절): 조합키만, CapsLock, Tab, Escape, F1~F12. Control·Alt·Meta 를 누른 채의 키도 아니다.
const CHORD = ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
const NOT_ANY = new Set(['ShiftLeft', 'ShiftRight', ...CHORD, 'CapsLock', 'Tab', 'Escape', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)]);

// 표에 있는 키인가. 기본 동작(쪽 구르기)을 막을지 가린다(TDD 5.2절).
export const isGameKey = (code) => GAME_KEYS.has(code);

export function createInput() {
  return { down: new Set(), latched: new Set(), pressed: new Set(), any: new Set(), wheel: 0, clicks: 0 };
}

// 다시 하기와 시작 때. 눌린 키를 잊는다. 그 키는 떼고 다시 눌러야 잡힌다.
export function resetInput(s) {
  for (const set of [s.down, s.latched, s.pressed, s.any]) set.clear();
  s.wheel = 0; s.clicks = 0;
}

// 자동 반복은 버린다. 이미 눌린 키의 keydown 도 눌린 순간이 아니다.
export function keyDown(s, code, { repeat = false, ctrl = false, alt = false, meta = false } = {}) {
  if (repeat || s.down.has(code)) return;
  s.down.add(code);
  s.pressed.add(code);
  if (!NOT_ANY.has(code) && !ctrl && !alt && !meta && !CHORD.some((c) => s.down.has(c))) s.any.add(code);
}

export function keyUp(s, code) {
  s.down.delete(code);
  s.latched.delete(code);
}

// 창이 포커스를 잃으면 눌린 키를 전부 뗀 것으로 친다(TDD 5.2절).
export function blur(s) {
  s.down.clear();
  s.latched.clear();
  s.pressed.clear();
  s.any.clear();
}

// 화소 단위로 맞춘다. 줄 단위(1)는 한 칸을 세 줄로 보아 100 / 3, 쪽 단위(2)는 100 을 곱한다(TDD 5.4절).
export function wheel(s, deltaY, deltaMode = 0) {
  s.wheel += deltaMode === 1 ? (deltaY * 100) / 3 : deltaMode === 2 ? deltaY * 100 : deltaY;
}

export function click(s) {
  s.clicks++;
}

// 이번 스텝의 입력. 부르면 눌린 순간·휠·클릭을 비운다.
// latch(): 이번 스텝에 아무 키로 친 키를 뗄 때까지 어떤 액션으로도 잡지 않는다(시작 키 걸쇠, TDD 5.3절). 이 스냅숏에도 바로 먹는다.
export function snapshot(s) {
  const down = new Set(s.down), pressed = new Set(s.pressed), any = new Set(s.any);
  const blocked = new Set(); // 이 스냅숏에서만 막는 키: 스텝 사이에 눌렀다 뗀 시작 키도 막는다
  const isOn = (c) => !s.latched.has(c) && !blocked.has(c);
  const snap = {
    anyPressed: any.size > 0,
    wheelDY: s.wheel,
    clicks: s.clicks,
    held: (action) => codesOf(action).some((c) => down.has(c) && isOn(c)),
    pressed: (action) => codesOf(action).some((c) => pressed.has(c) && isOn(c)),
    // 반대 방향 두 액션을 같이 누르면 0 이다(TDD 5.2절).
    axis: (neg, pos) => (snap.held(pos) ? 1 : 0) - (snap.held(neg) ? 1 : 0),
    latch() {
      for (const c of any) { blocked.add(c); if (s.down.has(c)) s.latched.add(c); }
    },
  };
  s.pressed.clear(); s.any.clear(); s.wheel = 0; s.clicks = 0;
  return snap;
}
