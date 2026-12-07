// 대화 진행(순수). 줄 번호, 줄이 선 뒤의 넘김 잠금, 누른 순간에만 넘김, Q 길게 눌러 건너뛰기. GDD 6.4절, TDD 6.3절.
// 누르고 있는 키는 여기까지 오지 않는다: advance 는 "눌린 순간" 한 스텝에만 참이다(입력 로직이 자동 반복을 버린다).
const EPS = 1e-6; // 1/60 초를 더해 쌓은 0.3 이 0.29999999 로 모자라지 않게

// id: 대화 id, lineCount: 줄 수. t 는 지금 줄이 선 뒤 흐른 초다.
export const openDialogue = (id, lineCount) => ({ id, line: 1, lineCount, t: 0 });

// 한 스텝. 입력 {advance, skip}. skip 은 Q 를 길게 눌러 건너뛰기가 일어난 스텝에만 참이다(아래 stepSkipHold, systems/flow.js 가 잇는다).
// 잠금(lockS) 안의 넘김은 버린다. skip 은 잠금과 상관없이 받는다.
// 넘김과 Q 가 같은 스텝이면 Q 가 이긴다(한 번만 닫힌다). 돌려주는 closed 는 null | 'end'(마지막 줄을 넘김) | 'skip'(Q).
export function stepDialogue(d, dt, lockS, { advance = false, skip = false }) {
  const t = d.t + dt;
  if (skip) return { d: { ...d, t }, closed: 'skip' };
  if (advance && t >= lockS - EPS) {
    return d.line >= d.lineCount ? { d: { ...d, t }, closed: 'end' } : { d: { ...d, line: d.line + 1, t: 0 }, closed: null };
  }
  return { d: { ...d, t }, closed: null };
}

// Q 길게 누르기(T15, 순수). 짧게 누르면 아무 일도 없고, holdS 초 동안 누르고 있어야 건너뛴다(fire 가 그 스텝에 한 번 참).
// 셈은 줄이 떠 있는 동안(active)에 새로 누른 Q 부터다: 그 전부터 누르고 있던 Q 는 떼고 다시 눌러야 한다.
// 입력 {active, pressed(이번 스텝에 눌린 순간), held(눌려 있음)}. p 는 진행 0~1(화면의 hold_ring 이 읽는다).
export const createSkipHold = () => ({ t: 0, on: false });
export function stepSkipHold(h, dt, { active = false, pressed = false, held = false }, holdS) {
  const on = active && (h.on || pressed) && (held || pressed);
  if (!on) return { h: createSkipHold(), fire: false, p: 0 };
  const t = h.t + dt;
  if (t >= holdS - EPS) return { h: createSkipHold(), fire: true, p: 1 };
  return { h: { t, on: held }, fire: false, p: t / holdS };
}
