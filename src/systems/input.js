// 입력 시스템. 창의 키·휠·마우스·포커스 사건을 logic/input.js 에 넘기고, 스텝마다 입력 스냅숏을 ctx.input 에 둔다. TDD 2.2절, 5절.
// ctx.input: held(액션), pressed(액션), anyPressed, wheelDY, clicks, axis(음의 액션, 양의 액션), latch()(시작 키 걸쇠).
// 사건은 init 에서 받기 시작하고 reset 이 눌림을 비우므로 불러오는 동안의 키는 버려진다(TDD 5.3절).
import { createInput, resetInput, keyDown, keyUp, blur, wheel, click, snapshot, isGameKey } from '../logic/input.js';

const s = createInput();
const onCanvas = (e) => e.target instanceof HTMLCanvasElement;

export default {
  name: 'input',
  init() {
    addEventListener('keydown', (e) => {
      const mods = { repeat: e.repeat, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey };
      // 쓰는 키의 기본 동작(쪽 구르기)은 막는다. 브라우저 단축키(Control·Alt·Meta 조합)와 표에 없는 키(F5, F12)는 건드리지 않는다.
      if (isGameKey(e.code) && !mods.ctrl && !mods.alt && !mods.meta) e.preventDefault();
      keyDown(s, e.code, mods);
    });
    addEventListener('keyup', (e) => keyUp(s, e.code));
    addEventListener('blur', () => blur(s));
    // 휠과 왼쪽 버튼은 캔버스 위에서만 센다(TDD 5.2절, 5.4절).
    addEventListener('wheel', (e) => { if (onCanvas(e)) { e.preventDefault(); wheel(s, e.deltaY, e.deltaMode); } }, { passive: false });
    addEventListener('mousedown', (e) => { if (e.button === 0 && onCanvas(e)) click(s); });
  },
  reset(ctx) {
    resetInput(s);
    ctx.input = snapshot(s);
  },
  step(dt, ctx) {
    ctx.input = snapshot(s);
  },
};
