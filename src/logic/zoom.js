// 배율 로직(순수). 휠 값 → 목표 배율, 목표를 따라가는 지금 배율. TDD 5.4절, 시험 main.js:264~271, :311.
// three 와 DOM 을 읽지 않는다. z = config.zoom { min, max, wheel_k, follow }.
import { covered } from './camera.js';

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

// ── 가장자리 제한(T14) ─────────────────────────────────────────────
// 배율은 휠로만 바뀐다(배율을 저절로 올리는 몫은 두지 않는다 — 저절로 숨쉬는 배율은 멀미 쪽으로 나쁘다, T14 수정 1회차).
// 화면이 조각 그림 밖으로 나가지 않게 하는 것은 초점 자리 제한뿐이다: 화면 가운데가 설 수 있는 자리(덮인 블록을 화면 반폭·반높이만큼 줄인 사각형들)로 당긴다.
// 조각은 대각선 계단 꼴이라 배율을 너무 넓히면 설 자리가 다리를 따라 끊긴다. config zoom.min 은 걸을 수 있는 곳 전부에서 전령을 화면 가운데에 둘 수 있는
// 가장 작은 고정 배율로 잰 값이다(실측 0.4440 → 여유를 두어 0.45). 좌표는 화면 평면 (u, v)(m)다.

// 조각 사각형들의 가장자리로 만든 격자 사각형 가운데 조각에 전부 덮이고 다른 것에 들어가지 않는 것(극대 블록). 조각이 같은 크기의 격자라
// 덮인 화면 사각형은 반드시 어느 극대 블록 안에 든다(화면이 걸친 격자 칸은 모두 조각이다).
export function coverBlocks(rects, eps = 1e-6) {
  const edges = (k0, k1) => [...rects.flatMap((r) => [r[k0], r[k1]])].sort((a, b) => a - b).filter((e, i, a) => i === 0 || e - a[i - 1] > eps);
  const us = edges('u0', 'u1'), vs = edges('v0', 'v1'), all = [];
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) for (let k = 0; k < vs.length; k++) for (let l = k + 1; l < vs.length; l++) {
    const b = { u0: us[i], u1: us[j], v0: vs[k], v1: vs[l] };
    if (covered(b, rects)) all.push(b);
  }
  const inside = (a, b) => a !== b && a.u0 >= b.u0 - eps && a.u1 <= b.u1 + eps && a.v0 >= b.v0 - eps && a.v1 <= b.v1 + eps;
  return all.filter((a) => !all.some((b) => inside(a, b)));
}

// 화면 크기(m). view = config.view
export const viewSize = (zoom, view) => { const vw = view.base_view_m / zoom; return { vw, vh: (vw * view.height_px) / view.width_px }; };

// 화면 (vw, vh) 의 가운데가 설 수 있는 사각형들. m: 사방 여유(m)
export const centerRegions = (blocks, vw, vh, m = 0) => blocks
  .map((b) => ({ u0: b.u0 + vw / 2 + m, u1: b.u1 - vw / 2 - m, v0: b.v0 + vh / 2 + m, v1: b.v1 - vh / 2 - m }))
  .filter((r) => r.u0 <= r.u1 && r.v0 <= r.v1);

// (u, v) 에서 가장 가까운 설 자리. 거리는 화면 반폭·반높이로 나눈 값의 큰 쪽(d = 0 이면 그 자리, 1 이면 화면 가장자리). 없으면 null
export function nearestCenter(regions, u, v, vw, vh) {
  let best = null;
  for (const r of regions) {
    const cu = Math.min(r.u1, Math.max(r.u0, u)), cv = Math.min(r.v1, Math.max(r.v0, v));
    const du = Math.abs(cu - u) / (vw / 2), dv = Math.abs(cv - v) / (vh / 2), d = Math.max(du, dv), e = du * du + dv * dv;
    if (!best || d < best.d - 1e-12 || (Math.abs(d - best.d) <= 1e-12 && e < best.e)) best = { u: cu, v: cv, d, e };
  }
  return best;
}

// 카메라 한 스텝. cam = { u, v }(지난 가운데), p = 전령 (u, v), zoom = 휠 배율(이미 부드럽게 따라간 값, 그대로 쓴다).
// o = { blocks, view: config.view, k: config.camera.follow, m: 여유(m) }.
// 1) 그 배율의 설 자리 중 전령에 가장 가까운 곳 t 를 정한다 2) 가운데가 t 쪽으로 지수로 따라간다 3) 따라간 자리를 다시 설 자리 안으로 당긴다(덮임 보장).
// 배율은 바꾸지 않는다. 설 자리가 하나도 없으면(zoom.min 아래로는 오지 않는다) 따라간 자리를 그대로 쓴다.
export function edgeStep(cam, p, zoom, dt, o) {
  const { blocks, view, k, m } = o, { vw, vh } = viewSize(zoom, view), regs = centerRegions(blocks, vw, vh, m);
  const t = nearestCenter(regs, p.u, p.v, vw, vh) ?? p, f = 1 - Math.exp(-k * dt);
  const q = { u: cam.u + (t.u - cam.u) * f, v: cam.v + (t.v - cam.v) * f }, c = nearestCenter(regs, q.u, q.v, vw, vh) ?? q;
  return { u: c.u, v: c.v, zoom };
}
