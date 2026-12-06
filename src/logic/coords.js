// 좌표(순수). GDD 좌표 ↔ 세계 좌표 ↔ 화면 좌표, 화면 방향 → 바닥 방향, 방향 각 → 겉모습 번호. TDD 1.1절, 4.3절, 5.1절.
// 세계 좌표 X = x - origin.x, Y = y - origin.y(manifest.origin_gdd). 카메라 축은 manifest.camera 에서 온다.

export const gddToWorld = (x, y, origin) => ({ X: x - origin.x, Y: y - origin.y });
export const worldToGdd = (X, Y, origin) => ({ x: X + origin.x, y: Y + origin.y });

// 세계의 점 → 화면 좌표 (u, v) = (p·right, p·up). 깊이는 w = p·fwd.
export function worldToScreen(X, Y, Z, cam) {
  const p = [X, Y, Z], dot = (a) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
  return { u: dot(cam.right), v: dot(cam.up), w: dot(cam.fwd) };
}

// 화면 좌표 (u, v) → 바닥(Z 0)의 세계 점. 바닥에서는 right 와 up 의 xy 성분이 2x2 식이다.
export function screenToFloor(u, v, cam) {
  const [a, b] = cam.right, [c, d] = cam.up, det = a * d - b * c;
  return { X: (u * d - b * v) / det, Y: (a * v - c * u) / det };
}

// 화면 방향(오른쪽 +1, 위쪽 +1) → 바닥 방향의 단위 벡터(GDD 좌표). W+A 면 x 만 준다. 입력이 0 이면 0.
export function screenDirToGdd(sx, sy, cam) {
  const unit = (v) => { const n = Math.hypot(v[0], v[1]); return [v[0] / n, v[1] / n]; };
  const r = unit(cam.right), u = unit(cam.up);
  const dx = sx * r[0] + sy * u[0], dy = sx * r[1] + sy * u[1], n = Math.hypot(dx, dy);
  return n < 1e-9 ? { dx: 0, dy: 0 } : { dx: dx / n, dy: dy / n };
}

// 겉모습 번호 0~7. 0 도가 2, 한 번 돌 때마다 1 씩이다(TDD 4.3절, 시험 main.js:297).
export const facingToSkin = (deg) => (((Math.round((deg + 90) / 45) % 8) + 8) % 8);
