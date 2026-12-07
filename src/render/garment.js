// 옷자락(치맛단·어깨 망토 끝·목도리 끝): 인물 메시 안에서 몸에서 떨어진 정점만 실시간으로 흔든다. 시험 장면 garment.js 를 그대로 옮겼다(TDD 1.3절, 3절 표).
// 정점마다 자유도(_loose, 0=몸에 붙음 … 1=끝단. 블렌더 s44 가 계산해 GLB 에 심는다)를 읽어, 붙은 곳은 뼈를 그대로 따르고
// 끝단은 관성·중력·바람을 받되 변 길이를 지킨다(위치 기반). 결과는 '뼈가 정한 자리에서 얼마나 벗어났나'(aOff, 세계 좌표)로 셰이더에 넘긴다.
import * as THREE from 'three';
const DMAX = 0.28;                                                  // 끝단이 뼈 자리에서 벗어날 수 있는 최대 거리(m)

export class Garment {
  constructor(skinned, opt = {}) {
    const g = skinned.geometry, P = g.attributes.position, N = g.attributes.normal, L = g.attributes._loose, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, idx = g.index.array;
    this.skinned = skinned; this.sk = skinned.skeleton; this.ok = !!L; this.sub = 2; if (!L) return;   // sub: 한 스텝의 하위 스텝 수. 품질 단계(T16, config garment_sub)가 바꾼다
    this.kWind = opt.wind ?? 1.0;
    // 같은 자리에 겹친 렌더 정점(UV 이음매)을 한 점으로 묶는다 — 따로 놀면 이음매가 벌어진다
    const key = i => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
    const use = new Uint8Array(P.count);                            // 끝단 정점 + 그 이웃 한 겹(이웃은 고정점 노릇)
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (L.getX(a) > 0.02 || L.getX(b) > 0.02 || L.getX(c) > 0.02) use[a] = use[b] = use[c] = 1; }
    const node = new Map(), of = new Int32Array(P.count).fill(-1), first = [];
    for (let i = 0; i < P.count; i++) if (use[i]) { const k = key(i); let id = node.get(k); if (id === undefined) { id = first.length; node.set(k, id); first.push(i); } of[i] = id; }
    const n = this.n = first.length; this.of = of;
    const bm = skinned.bindMatrix, v = new THREE.Vector3(), nm = new THREE.Matrix3().setFromMatrix4(bm);
    this.pb = new Float32Array(n * 3); this.nb = new Float32Array(n * 3); this.loose = new Float32Array(n); this.bi = new Uint16Array(n * 4); this.bw = new Float32Array(n * 4);
    for (let j = 0; j < n; j++) {
      const i = first[j]; v.fromBufferAttribute(P, i).applyMatrix4(bm); this.pb.set([v.x, v.y, v.z], j * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.nb.set([v.x, v.y, v.z], j * 3);
      this.loose[j] = L.getX(i) > 0.02 ? L.getX(i) : 0; let s = 0; for (let c = 0; c < 4; c++) { this.bi[j * 4 + c] = SI.getComponent(i, c); s += this.bw[j * 4 + c] = SW.getComponent(i, c); } for (let c = 0; c < 4; c++) this.bw[j * 4 + c] /= s || 1;
    }
    const es = new Set(), cons = [], add = (a, b) => { if (a === b || (this.loose[a] === 0 && this.loose[b] === 0)) return; const k = a < b ? a * n + b : b * n + a; if (es.has(k)) return; es.add(k);
      cons.push(a, b, Math.hypot(this.pb[a * 3] - this.pb[b * 3], this.pb[a * 3 + 1] - this.pb[b * 3 + 1], this.pb[a * 3 + 2] - this.pb[b * 3 + 2])); };
    for (let t = 0; t < idx.length; t += 3) { const a = of[idx[t]], b = of[idx[t + 1]], c = of[idx[t + 2]]; if (a < 0 || b < 0 || c < 0) continue; add(a, b); add(b, c); add(c, a); }
    this.cons = Float32Array.from(cons); this.nc = cons.length / 3;
    this.x = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.tg = new Float32Array(n * 3); this.tn = new Float32Array(n * 3); this.started = false;
    this.off = new THREE.BufferAttribute(new Float32Array(P.count * 3), 3); this.off.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aOff', this.off);
    this.info = { nodes: n, free: this.loose.reduce((s, l) => s + (l > 0 ? 1 : 0), 0), cons: this.nc };
  }
  targets() {                                                       // 뼈가 정한 자리와 법선(세계 좌표). 셰이더의 스키닝과 같은 식
    const { n, pb, nb, bi, bw, tg, tn } = this, B = this.sk.boneMatrices;
    for (let j = 0; j < n; j++) {
      const x = pb[j * 3], y = pb[j * 3 + 1], z = pb[j * 3 + 2], a = nb[j * 3], b = nb[j * 3 + 1], c = nb[j * 3 + 2]; let tx = 0, ty = 0, tz = 0, ux = 0, uy = 0, uz = 0;
      for (let k = 0; k < 4; k++) { const w = bw[j * 4 + k]; if (w === 0) continue; const o = bi[j * 4 + k] * 16;
        tx += w * (B[o] * x + B[o + 4] * y + B[o + 8] * z + B[o + 12]); ty += w * (B[o + 1] * x + B[o + 5] * y + B[o + 9] * z + B[o + 13]); tz += w * (B[o + 2] * x + B[o + 6] * y + B[o + 10] * z + B[o + 14]);
        ux += w * (B[o] * a + B[o + 4] * b + B[o + 8] * c); uy += w * (B[o + 1] * a + B[o + 5] * b + B[o + 9] * c); uz += w * (B[o + 2] * a + B[o + 6] * b + B[o + 10] * c); }
      const l = 1 / (Math.hypot(ux, uy, uz) || 1); tg[j * 3] = tx; tg[j * 3 + 1] = ty; tg[j * 3 + 2] = tz; tn[j * 3] = ux * l; tn[j * 3 + 1] = uy * l; tn[j * 3 + 2] = uz * l;
    }
  }
  step(dt, wind, t) {
    if (!this.ok) return; this.sk.update(); this.targets();
    const { n, x, p, tg, tn, loose, cons, nc } = this;
    if (!this.started) { x.set(tg); p.set(tg); this.started = true; }
    const SUB = this.sub, h = Math.min(dt, 1 / 30) / SUB, h2 = h * h, ws = Math.hypot(wind.x, wind.y) || 1e-6, wx = wind.x / ws, wy = wind.y / ws, kw = this.kWind;
    const run = dt > 0 && Number.isFinite(dt);                     // 첫 프레임 dt=0·NaN·음수면 풀지 않고 제자리(h=0 이면 (x-p)/h 가 0/0)
    for (let s = 0; run && s < SUB; s++) {
      const tt = t + s * h;
      for (let j = 0; j < n; j++) {
        const o = j * 3, l = loose[j]; if (l === 0) { p[o] = x[o] = tg[o]; p[o + 1] = x[o + 1] = tg[o + 1]; p[o + 2] = x[o + 2] = tg[o + 2]; continue; }
        const vx = (x[o] - p[o]) / h, vy = (x[o + 1] - p[o + 1]) / h, vz = (x[o + 2] - p[o + 2]) / h, nx = tn[o], ny = tn[o + 1], nz = tn[o + 2];
        // 바람: 바람길을 따라 흘러가는 물결(펄럭임) + 천이 바람을 받는 면 방향의 힘
        const along = x[o] * wx + x[o + 1] * wy, ph = along * 7.0 - tt * (5.0 + ws * 0.9) + x[o + 2] * 4.0, fl = 0.55 + 0.45 * Math.sin(ph) + 0.30 * Math.sin(ph * 2.3 + 1.7 + j * 0.37);
        const rx = wind.x * fl - vx, ry = wind.y * fl - vy, rz = -vz, d = (rx * nx + ry * ny + rz * nz) * 9.0 * kw;
        let ax = nx * d + rx * 1.6 * kw, ay = ny * d + ry * 1.6 * kw, az = nz * d + rz * 1.6 * kw - 9.8 * 0.35;
        const am = Math.hypot(ax, ay, az); if (am > 90) { const k = 90 / am; ax *= k; ay *= k; az *= k; }
        const dmp = 0.965, qx = x[o] + (x[o] - p[o]) * dmp + ax * h2 * l, qy = x[o + 1] + (x[o + 1] - p[o + 1]) * dmp + ay * h2 * l, qz = x[o + 2] + (x[o + 2] - p[o + 2]) * dmp + az * h2 * l;
        p[o] = x[o]; p[o + 1] = x[o + 1]; p[o + 2] = x[o + 2];
        const k = 1 - Math.pow(1 - (0.035 + 0.5 * (1 - l) * (1 - l)), h * 120);    // 몸 쪽일수록 뼈 자리로 빨리 돌아온다
        x[o] = qx + (tg[o] - qx) * k; x[o + 1] = qy + (tg[o + 1] - qy) * k; x[o + 2] = qz + (tg[o + 2] - qz) * k;
      }
      for (let it = 0; it < 2; it++) for (let c = 0; c < nc; c++) {     // 변 길이 지키기
        const a = cons[c * 3] * 3, b = cons[c * 3 + 1] * 3, r = cons[c * 3 + 2], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], len = Math.hypot(dx, dy, dz) || 1e-6;
        const wa = loose[a / 3], wb = loose[b / 3], k = (len - r) / len / (wa + wb) * 0.9;
        x[a] += dx * k * wa; x[a + 1] += dy * k * wa; x[a + 2] += dz * k * wa; x[b] -= dx * k * wb; x[b + 1] -= dy * k * wb; x[b + 2] -= dz * k * wb;
      }
      for (let j = 0; j < n; j++) {                                  // 몸속으로 파고들지 않게, 너무 멀리 가지 않게
        const o = j * 3, l = loose[j]; if (l === 0) continue; let dx = x[o] - tg[o], dy = x[o + 1] - tg[o + 1], dz = x[o + 2] - tg[o + 2];
        const dn = dx * tn[o] + dy * tn[o + 1] + dz * tn[o + 2], lim = -0.012 * l; if (dn < lim) { const c = dn - lim; dx -= tn[o] * c; dy -= tn[o + 1] * c; dz -= tn[o + 2] * c; }
        const m = Math.hypot(dx, dy, dz), mx = DMAX * l; if (m > mx) { const k = mx / m; dx *= k; dy *= k; dz *= k; }
        x[o] = tg[o] + dx; x[o + 1] = tg[o + 1] + dy; x[o + 2] = Math.max(0.02, tg[o + 2] + dz);
      }
    }
    const a = this.off.array, of = this.of;
    for (let i = 0; i < of.length; i++) { const j = of[i]; if (j < 0) continue; a[i * 3] = x[j * 3] - tg[j * 3]; a[i * 3 + 1] = x[j * 3 + 1] - tg[j * 3 + 1]; a[i * 3 + 2] = x[j * 3 + 2] - tg[j * 3 + 2]; }
    this.off.needsUpdate = true;
  }
}
