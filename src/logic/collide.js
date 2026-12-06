// 충돌(순수). 걷는 범위에 가두고, 원과 상자에서 밀어내고, 겹침을 따로 센다. TDD 3절 표, 4.2절, 6.2절(collision.overlap).
// 좌표는 전부 GDD 좌표다. 충돌체는 manifest.json 의 것에 origin_gdd 를 더한 것(data-check.js 의 collidersGdd, walkGdd).
// 밀어내기(pushOut)와 겹침 세기(overlapCount)는 일부러 다른 식이다: 센 쪽은 data-check.js 의 gapCircleTo 로 따로 잰다.
import { collidersGdd, walkGdd, gapCircleTo } from './data-check.js';

export const PUSH_MARGIN = 1e-5; // 밀어낸 자리가 충돌체에 닿지 않을 만큼만 더 민다
export const OVERLAP_EPS = 1e-6; // 이보다 깊이 겹쳐야 겹침으로 센다
const PASSES = 2;                // 두 번 밀어내고도 겹치면 이동을 버린다

// 부딪힐 것들: 충돌체(상자·원)와 NPC 원. npcs = [{x, y, r}]
export function buildBodies(map, npcs) {
  return [...collidersGdd(map), ...npcs.map((n) => ({ id: n.id, shape: 'circle', cx: n.x, cy: n.y, r: n.r }))];
}

export const clampWalk = (p, walk) => ({ x: Math.min(walk.x[1], Math.max(walk.x[0], p.x)), y: Math.min(walk.y[1], Math.max(walk.y[0], p.y)) });

// 반지름 r 인 원(p)이 body 와 겹치면 닿지 않는 가장 가까운 자리로 민다. 안 겹치면 그대로.
export function pushOut(p, r, body) {
  if (body.shape === 'circle') {
    const dx = p.x - body.cx, dy = p.y - body.cy, d = Math.hypot(dx, dy), need = r + body.r;
    if (d >= need) return p;
    const nx = d < 1e-9 ? 1 : dx / d, ny = d < 1e-9 ? 0 : dy / d;
    return { x: body.cx + nx * (need + PUSH_MARGIN), y: body.cy + ny * (need + PUSH_MARGIN) };
  }
  const t = ((body.rot_deg ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const dx = p.x - body.cx, dy = p.y - body.cy, lx = dx * c + dy * s, ly = -dx * s + dy * c;
  const qx = Math.min(body.hx, Math.max(-body.hx, lx)), qy = Math.min(body.hy, Math.max(-body.hy, ly));
  const ox = lx - qx, oy = ly - qy, d = Math.hypot(ox, oy);
  let nx, ny, to;
  if (d > 0) {
    if (d >= r) return p;
    nx = ox / d; ny = oy / d; to = r + PUSH_MARGIN;
    return back(body, c, s, qx + nx * to, qy + ny * to);
  }
  // 중심이 상자 속이면 가장 가까운 면으로 나간다
  const ex = body.hx - Math.abs(lx), ey = body.hy - Math.abs(ly);
  return ex < ey
    ? back(body, c, s, Math.sign(lx || 1) * (body.hx + r + PUSH_MARGIN), ly)
    : back(body, c, s, lx, Math.sign(ly || 1) * (body.hy + r + PUSH_MARGIN));
}
const back = (b, c, s, lx, ly) => ({ x: b.cx + lx * c - ly * s, y: b.cy + lx * s + ly * c });

// 겹침의 수: 걷는 범위를 벗어난 것(1)과 겹친 충돌체의 수. 0 이면 서 있어도 되는 자리다.
export function overlapCount(p, r, bodies, walk) {
  let n = p.x < walk.x[0] - OVERLAP_EPS || p.x > walk.x[1] + OVERLAP_EPS || p.y < walk.y[0] - OVERLAP_EPS || p.y > walk.y[1] + OVERLAP_EPS ? 1 : 0;
  for (const b of bodies) if (gapCircleTo({ cx: p.x, cy: p.y, r }, b) < -OVERLAP_EPS) n++;
  return n;
}

// from → to 로 가려는 원 하나의 이동. 범위에 가두고 두 번 밀어낸 뒤에도 겹치면 이동을 버리고 from 에 둔다.
// 한 축만 막히면 다른 축은 그대로 간다(범위는 축마다 따로 가두고, 원·상자는 면의 바깥쪽으로 밀어 미끄러진다).
export function moveCircle(from, to, r, bodies, walk) {
  let p = clampWalk(to, walk);
  for (let i = 0; i < PASSES; i++) {
    for (const b of bodies) p = pushOut(p, r, b);
    p = clampWalk(p, walk);
  }
  return overlapCount(p, r, bodies, walk) === 0 ? { x: p.x, y: p.y, discarded: false } : { x: from.x, y: from.y, discarded: true };
}

export { walkGdd };
