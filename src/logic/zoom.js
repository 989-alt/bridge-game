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

// ── 가장자리 배율(T14) ─────────────────────────────────────────────
// 배율을 0.3 까지 넓히면 화면(66.7 m × 37.5 m)이 조각 그림 밖으로 나간다. 조각은 대각선 계단 꼴이라 그 배율에서는 다리를 따라 덮인 화면이 끊긴다.
// 그래서 (1) 화면 가운데가 설 수 있는 자리(덮인 블록을 화면 반폭·반높이만큼 줄인 사각형들)로 초점을 당기고,
// (2) 전령이 화면 가운데 keep 몫 안에 남는 화면이 없으면 배율을 그만큼만 키운다(좁힌다). 좌표는 화면 평면 (u, v)(m)다.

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

const BISECT = 30; // 배율 이분 횟수(0.3~1.2 를 1e-9 아래로)

// 전령 (u, v) 가 화면 가운데 keep 몫 안에 드는 덮인 화면이 있는 가장 작은 배율. zUser(휠로 정한 배율)보다 작아지지 않고 z.max 를 넘지 않는다.
export function fitZoom(blocks, u, v, zUser, z, view, keep, m = 0) {
  const ok = (zz) => { const { vw, vh } = viewSize(zz, view), c = nearestCenter(centerRegions(blocks, vw, vh, m), u, v, vw, vh); return !!c && c.d <= keep; };
  if (zUser >= z.max || ok(zUser)) return Math.min(zUser, z.max);
  if (!ok(z.max)) return z.max;
  let lo = zUser, hi = z.max;
  for (let i = 0; i < BISECT; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}

// 가운데 (u, v) 의 화면이 덮이는 가장 작은 배율(zFrom 이상). z.max 에서도 안 덮이면 null
export function coverZoom(blocks, u, v, zFrom, z, view, m = 0) {
  const ok = (zz) => { const { vw, vh } = viewSize(zz, view); return centerRegions(blocks, vw, vh, m).some((r) => u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1); };
  if (ok(zFrom)) return zFrom;
  if (zFrom >= z.max || !ok(z.max)) return null;
  let lo = zFrom, hi = z.max;
  for (let i = 0; i < BISECT; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}

// 카메라 한 스텝. cam = { u, v, boost }(지난 가운데와 가장자리 배율 몫), p = 전령 (u, v), zUser = 휠 배율(이미 부드럽게 따라간 값).
// o = { blocks, z: config.zoom, view: config.view, k: config.camera.follow, keep: config.camera.keep, rate: config.camera.edge_rate, m: 여유(m) }.
// 화면 배율 = zUser × boost(≥ 1). 휠로 바꾼 배율은 그대로 지나가고, 가장자리 때문에 더하는 몫(boost)만 초당 rate(로그 배율)로 천천히 바뀐다.
// 1) 맞는 배율 zFit 과 그 배율의 설 자리 중 전령에 가장 가까운 곳 t 를 정한다 2) 가운데가 t 쪽으로 지수로 따라간다
// 3) 따라간 자리의 화면이 덮이려면 boost 가 이번 스텝 한도보다 커야 하면(설 자리 사이를 건너는 중) 한도 안에서 덮이는 데까지만 간다.
//    지난 자리부터 한도를 넘으면(휠로 넓혀 덮이지 않게 된 때) 덮임을 먼저 지켜 boost 를 바로 올린다. 화면 밖이 보이는 일은 없다.
export function edgeStep(cam, p, zUser, dt, o) {
  const { blocks, z, view, k, keep, rate, m } = o;
  const zFit = fitZoom(blocks, p.u, p.v, zUser, z, view, keep, m), { vw, vh } = viewSize(zFit, view);
  const t = nearestCenter(centerRegions(blocks, vw, vh, m), p.u, p.v, vw, vh) ?? p;
  const f = 1 - Math.exp(-k * dt), at = (s) => ({ u: cam.u + (t.u - cam.u) * f * s, v: cam.v + (t.v - cam.v) * f * s });
  const bMax = z.max / zUser, b0 = Math.min(cam.boost ?? 1, bMax), bHi = Math.min(b0 * Math.exp(rate * dt), bMax), bLo = Math.max(1, b0 * Math.exp(-rate * dt));
  const need = (q) => { const zc = coverZoom(blocks, q.u, q.v, zUser, z, view, m); return zc === null ? Infinity : zc / zUser; };
  let q = at(1), n = need(q);
  if (n > bHi) {
    let lo = 0, hi = 1;
    for (let i = 0; i < BISECT; i++) { const mid = (lo + hi) / 2; if (need(at(mid)) <= bHi) lo = mid; else hi = mid; }
    q = at(lo); n = need(q);
    if (n === Infinity) { q = { u: cam.u, v: cam.v }; n = Math.min(need(q), bMax); }
  }
  const boost = Math.min(Math.max(Math.min(Math.max(zFit / zUser, bLo), bHi), n), bMax);
  return { u: q.u, v: q.v, boost, zoom: zUser * boost, zFit };
}
