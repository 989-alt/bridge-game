// 배율 로직(순수). 휠 값 → 목표 배율, 목표를 따라가는 지금 배율. TDD 5.4절, 시험 main.js:264~271, :311.
// three 와 DOM 을 읽지 않는다. z = config.zoom { min, max, wheel_k, follow }.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const createZoom = (start) => ({ zoom: start, target: start });

// 목표 배율에 exp(-deltaY × wheel_k) 를 곱하고 min~max 에 가둔다. 음수가 당김(배율이 커짐)이다.
export const wheelTarget = (target, wheelDY, z) => clamp(target * Math.exp(-wheelDY * z.wheel_k), z.min, z.max);

// 한 스텝. locked 면 휠을 버린다 — 쌓아 두지 않으므로 풀린 뒤에도 그동안의 휠이 먹지 않는다.
// 지금 배율은 목표를 지수로 따라가고, 차가 0.0001 아래면 목표에 맞춘다.
export function stepZoom(s, wheelDY, dt, z, locked) {
  const target = locked || !wheelDY ? s.target : wheelTarget(s.target, wheelDY, z);
  let zoom = s.zoom + (target - s.zoom) * (1 - Math.exp(-z.follow * dt));
  if (Math.abs(target - zoom) < 1e-4) zoom = target;
  return { zoom, target };
}
