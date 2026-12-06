// 카메라 로직(순수). 전령을 따라가는 초점, 화면 사각형이 조각에 덮이는지, 덮인 채 갈 수 있는 데까지만 가기, 세계의 점 ↔ 화면의 점. TDD 3.3절.
// 화면 사각형과 조각은 같은 (u, v) 평면(u = p·right, v = p·up)의 사각형이다. 좌표는 GDD(x, y)이고 바닥(Z 0)만 다룬다.
import { gddToWorld, worldToGdd, worldToScreen, screenToFloor } from './coords.js';

const FOLLOW_ITER = 24; // 이분 횟수. 한 스텝 거리(수 cm)를 1e-8 m 아래로 좁힌다

// 조각 목록(manifest.cells) → 사각형 목록
export const cellRects = (cells) => cells.map((c) => ({ u0: c.u0, v0: c.v0, u1: c.u0 + c.size_m, v1: c.v0 + c.size_m }));

// 초점(GDD)과 화면 크기(m)로 화면 사각형을 낸다
export function viewRect(x, y, vw, vh, cam, origin) {
  const w = gddToWorld(x, y, origin), s = worldToScreen(w.X, w.Y, 0, cam);
  return { u0: s.u - vw / 2, v0: s.v - vh / 2, u1: s.u + vw / 2, v1: s.v + vh / 2 };
}

// 사각형이 조각들의 합에 전부 덮이는가. 사각형을 조각 가장자리로 잘라 나온 작은 칸마다 가운데가 어느 조각 안에 드는지 본다.
// eps: 이음매의 부동소수 틈을 메우려고 조각을 이만큼 부풀린다. 이보다 넓은 빈칸은 덮이지 않은 것이다.
export function covered(rect, rects, eps = 1e-4) {
  const R = rects.map((r) => ({ u0: r.u0 - eps, v0: r.v0 - eps, u1: r.u1 + eps, v1: r.v1 + eps }));
  const cut = (lo, hi, key0, key1) => [lo, hi, ...R.flatMap((r) => [r[key0], r[key1]]).filter((e) => e > lo && e < hi)].sort((a, b) => a - b);
  const us = cut(rect.u0, rect.u1, 'u0', 'u1'), vs = cut(rect.v0, rect.v1, 'v0', 'v1');
  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      if (us[i + 1] - us[i] <= 0 || vs[j + 1] - vs[j] <= 0) continue;
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      if (!R.some((r) => cu >= r.u0 && cu <= r.u1 && cv >= r.v0 && cv <= r.v1)) return false;
    }
  }
  return true;
}

// 초점을 한 스텝 따라가게 한다. prev·target 은 GDD {x, y}. 가려던 자리가 덮이면 거기로, 아니면 prev 에서 그쪽으로 덮인 채 갈 수 있는 데까지만 간다.
// o = { rects, cam, origin, vw, vh, eps, margin }. margin: 화면 사각형을 사방으로 이만큼 넓혀 덮이는지 본다(카메라 자리가 배경 화소에 맞춰 반올림되는 틈. 관찰 쪽은 부풀림 없이 실제 사각형을 그대로 본다). shortcut: prev 가 이미 덮이지 않았으면 제자리에 둔다(M0 에서는 일어나지 않는다), 일어나면 덮인 쪽으로 되돌리는 갈래를 더한다.
export function followStep(prev, target, dt, k, o) {
  const f = 1 - Math.exp(-k * dt), dx = (target.x - prev.x) * f, dy = (target.y - prev.y) * f;
  const at = (t) => ({ x: prev.x + dx * t, y: prev.y + dy * t });
  const m = 2 * (o.margin ?? 0), ok = (p) => covered(viewRect(p.x, p.y, o.vw + m, o.vh + m, o.cam, o.origin), o.rects, o.eps);
  if (ok(at(1))) return at(1);
  if (!ok(at(0))) return { x: prev.x, y: prev.y };
  let lo = 0, hi = 1;
  for (let i = 0; i < FOLLOW_ITER; i++) { const mid = (lo + hi) / 2; if (ok(at(mid))) lo = mid; else hi = mid; }
  return at(lo);
}

// 바닥의 점(GDD) → 화면 화소. 초점이 화면 가운데((W/2, H/2) = (836, 470.5))다. 화소 비율은 W / 화면 가로(m)다.
export function gddToPixel(x, y, focus, vw, view, cam, origin) {
  const p = gddToWorld(x, y, origin), f = gddToWorld(focus.x, focus.y, origin);
  const s = worldToScreen(p.X, p.Y, 0, cam), c = worldToScreen(f.X, f.Y, 0, cam), pxm = view.width_px / vw;
  return { sx: view.width_px / 2 + (s.u - c.u) * pxm, sy: view.height_px / 2 - (s.v - c.v) * pxm };
}

// 화면 화소 → 바닥의 점(GDD). gddToPixel 의 되돌림
export function pixelToGdd(sx, sy, focus, vw, view, cam, origin) {
  const f = gddToWorld(focus.x, focus.y, origin), c = worldToScreen(f.X, f.Y, 0, cam), pxm = view.width_px / vw;
  const w = screenToFloor(c.u + (sx - view.width_px / 2) / pxm, c.v - (sy - view.height_px / 2) / pxm, cam);
  return worldToGdd(w.X, w.Y, origin);
}
