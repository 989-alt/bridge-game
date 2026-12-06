// 컷 전환(순수). 지금 컷과 앞 컷, 각 컷이 떠 있은 시간에서 겹침 정도와 커짐을 낸다. GDD 6.4절, TDD 2.2절.
// 줄에 붙은 컷이 앞 줄과 다르면 cut_cross_s 동안 겹쳐 바뀐다. 같은 컷이면 전환이 없고 커짐이 이어진다.
// 대화가 닫히면(컷 null) 전부 처음 값이 된다 — 다음 대화의 첫 컷이 앞 컷과 섞이지 않는다.

// 한 컷이 cut_grow(3%)까지 커지는 데 드는 초. GDD 는 "한 컷에 3%쯤"만 정했다 [안]: 한두 줄을 읽는 시간으로 잡았다.
export const GROW_S = 6;

export const createCuts = () => ({ cur: null, prev: null, t: 0, prevT: 0 });

// cut: 지금 줄의 컷 id("C1"~), 대화가 없으면 null. t·prevT 는 지금 컷과 앞 컷이 떠 있은 초다.
export function stepCuts(s, cut, dt) {
  if (cut === null) return createCuts();
  if (s.cur === null) return { cur: cut, prev: null, t: 0, prevT: 0 }; // 대화의 첫 컷은 검은 막이 가려 주므로 겹치지 않는다
  if (cut === s.cur) return { ...s, t: s.t + dt, prevT: s.prevT + dt };
  return { cur: cut, prev: s.cur, t: 0, prevT: s.t };
}

// 커짐 비율 0~grow. 떠 있은 시간에 비례하고 grow 에서 멈춘다.
export const growOf = (t, grow) => grow * Math.min(1, t / GROW_S);

// 그릴 것. a = 밑에 깔리는 앞 컷(없으면 null), b = 위에 겹쳐 오는 지금 컷, mix = b 의 짙기 0~1, top = 더 진하게 보이는 컷.
export function cutView(s, { cut_cross_s, cut_grow }) {
  const mix = s.prev === null ? 1 : Math.min(1, s.t / cut_cross_s);
  const a = mix < 1 ? s.prev : null;
  return { a, b: s.cur, mix, growA: growOf(s.prevT, cut_grow), growB: growOf(s.t, cut_grow), top: a !== null && mix < 0.5 ? a : s.cur };
}
