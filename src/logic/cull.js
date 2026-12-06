// 화면 가려 보기(순수). 화면 사각형·여유 사각형 판정, 발밑 그늘 자리 배정, 화면 밖 옷자락을 돌아가며 풀 인물 고르기. TDD 7절, T11.
// 사각형은 화면 좌표 (u, v)(TDD 1.1절)의 직사각형이다. 거리(원)가 아니라 화면의 가로·세로로 판정한다.
import { gddToWorld, worldToScreen } from './coords.js';

// 발밑 그늘 자리 수(render/cells.js 셰이더): 15명 × 3자리(몸 아래, 두 발). 0.5배 화면에 15명이 다 들어와도 모두 받는다
export const AO_SLOTS = 45;
export const CLOTH_MARGIN_M = 2.0; // 여유(화면 m). 키 1.8 m 인 인물이 발을 화면 아래 밖에 두어도 몸과 옷자락이 보일 수 있는 거리를 덮는다
const EPS = 1e-9;

// view = { x, y, zoom }(GDD), cfgView = config.view, cam = manifest.camera, origin = manifest.origin_gdd.
// 돌려주는 값: 초점의 화면 자리(u, v)와 반너비·반높이(m). 화면 가로는 base_view_m / zoom, 세로는 그 높이 비율이다.
export function screenBox(view, cfgView, cam, origin) {
  const f = gddToWorld(view.x, view.y, origin), c = worldToScreen(f.X, f.Y, 0, cam), vw = cfgView.base_view_m / view.zoom;
  return { u: c.u, v: c.v, hw: vw / 2, hh: (vw * cfgView.height_px) / cfgView.width_px / 2, cam, origin };
}

// 바닥의 GDD 자리 (x, y) 가 사각형에 여유 margin(m)을 더한 사각형 안인가(경계는 안)
export function inBox(box, x, y, margin = 0) {
  const w = gddToWorld(x, y, box.origin), s = worldToScreen(w.X, w.Y, 0, box.cam);
  return Math.abs(s.u - box.u) <= box.hw + margin + EPS && Math.abs(s.v - box.v) <= box.hh + margin + EPS;
}

// 발밑 그늘 자리 배정. people[i] = { onScreen, n: 그늘 자리 수 }. 인물의 0번 자리가 가장 먼저다(몸 아래 그늘: 무게가 늘 0 보다 크다).
// 화면 밖 인물은 받지 않는다. 화면 안 인물이 먼저 0번 자리를 하나씩 받고, 남은 자리를 나머지 그늘에 앞 인물부터 준다.
// 돌려주는 값: [{ who, k }] — 인물 번호와 그 인물의 그늘 번호. 길이는 slots 를 넘지 않는다.
export function assignShade(people, slots) {
  const out = [], on = people.map((p, who) => ({ ...p, who })).filter((p) => p.onScreen && p.n > 0);
  for (const p of on) { if (out.length >= slots) return out; out.push({ who: p.who, k: 0 }); }
  for (const p of on) for (let k = 1; k < p.n; k++) { if (out.length >= slots) return out; out.push({ who: p.who, k }); }
  return out;
}

// 옷자락을 이번 스텝에 풀 인물. near[i] = 여유 사각형 안인가. 안 인물은 전부, 밖 인물은 cursor 다음 차례 한 명만.
// cursor 는 지난번에 푼 밖 인물 번호(처음은 -1). 돌려주는 값: { solve: 참·거짓 배열, cursor }
export function pickSolve(near, cursor) {
  const n = near.length, solve = near.slice();
  for (let k = 1; k <= n; k++) {
    const i = (((cursor + k) % n) + n) % n;
    if (!near[i]) { solve[i] = true; return { solve, cursor: i }; }
  }
  return { solve, cursor };
}
