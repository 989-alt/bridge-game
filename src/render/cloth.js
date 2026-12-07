// 따로 만든 천 조각(전령의 망토). 위치 기반 시뮬(PBD)로 매 스텝 푼다. 고정점은 뼈를 따라가고, 나머지는 중력·바람·몸통 캡슐 충돌로 움직인다.
// 시험 장면 cloth.js 를 그대로 옮겼다. 바뀐 것은 몸통 캡슐 표(시험 cloth.js:5~7)를 char.json 의 caps 에서 받는 것뿐이다. TDD 1.3절, 3절 표, 4.6절.
import * as THREE from 'three';
const sanitize = n => n.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');

export class Cloth {
  constructor(data, skinned, map, caps) {   // caps: [[뼈 이름, 다음 뼈 이름, 반지름 m], ...](char.json)
    const n = this.n = data.n, sk = skinned.skeleton, byName = Object.fromEntries(sk.bones.map((b, i) => [b.name, i]));
    this.skinned = skinned; this.sk = sk;
    this.rest = new Float32Array(n * 3);                           // glTF 좌표(Y 위)로 바꾼 기본 자세
    for (let i = 0; i < n; i++) { this.rest[i * 3] = data.pos[i * 3]; this.rest[i * 3 + 1] = data.pos[i * 3 + 2]; this.rest[i * 3 + 2] = -data.pos[i * 3 + 1]; }
    this.bones = Object.keys(data.bones).map(k => ({ i: byName[sanitize(k)], w: Float32Array.from(data.bones[k]) }));
    this.pin = Float32Array.from(data.pin); this.x = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.tg = new Float32Array(n * 3); this.tg0 = new Float32Array(n * 3); this.acc = new Float32Array(n * 3);
    // 제약: 변(늘어남), 대각선(비틀림), 한 칸 건너(굽힘)
    const cons = [], add = (a, b, k) => { const dx = data.pos[a * 3] - data.pos[b * 3], dy = data.pos[a * 3 + 1] - data.pos[b * 3 + 1], dz = data.pos[a * 3 + 2] - data.pos[b * 3 + 2]; cons.push(a, b, Math.hypot(dx, dy, dz), k); };
    for (const [a, b] of data.edges) add(a, b, 1.0);
    for (const q of data.quads) { add(q[0], q[2], 0.55); add(q[1], q[3], 0.55); }
    const nb = Array.from({ length: n }, () => []); for (const [a, b] of data.edges) { nb[a].push(b); nb[b].push(a); }
    for (let i = 0; i < n; i++) for (let u = 0; u < nb[i].length; u++) for (let v = u + 1; v < nb[i].length; v++) {       // 마주 보는 이웃끼리(거의 일직선)만
      const a = nb[i][u], b = nb[i][v], ax = data.pos[a * 3] - data.pos[i * 3], ay = data.pos[a * 3 + 1] - data.pos[i * 3 + 1], az = data.pos[a * 3 + 2] - data.pos[i * 3 + 2];
      const bx = data.pos[b * 3] - data.pos[i * 3], by = data.pos[b * 3 + 1] - data.pos[i * 3 + 1], bz = data.pos[b * 3 + 2] - data.pos[i * 3 + 2];
      if ((ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) < -0.8) add(a, b, 0.22);
    }
    this.cons = Float32Array.from(cons); this.nc = cons.length / 4;
    const idx = []; for (const q of data.quads) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); for (const t of data.tris) idx.push(...t); this.idx = Uint32Array.from(idx);
    this.caps = caps.map(([a, b, r]) => ({ a: sk.bones[byName[sanitize(a)]], b: sk.bones[byName[sanitize(b)]], r, pa: new THREE.Vector3(), pb: new THREE.Vector3() })).filter(c => c.a && c.b);
    const g = this.geo = new THREE.BufferGeometry(); this.posAttr = new THREE.BufferAttribute(this.x, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(data.uv), 2)); g.setIndex(new THREE.BufferAttribute(this.idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 })); this.mesh.frustumCulled = false;
    this.m = new THREE.Matrix4(); this.started = false;
    this.sub = 4;                                                  // 한 스텝의 하위 스텝 수. 품질 단계(T16, config cloth_sub)가 바꾼다
  }
  targets() {                                                      // 뼈를 따라간 자리(세계 좌표)
    const { n, rest, tg, bones, sk, skinned, m } = this; tg.fill(0);
    for (const b of bones) {
      m.multiplyMatrices(sk.bones[b.i].matrixWorld, sk.boneInverses[b.i]).multiply(skinned.bindMatrix); const e = m.elements;
      for (let i = 0; i < n; i++) { const w = b.w[i]; if (w === 0) continue; const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
        tg[i * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); tg[i * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); tg[i * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]); }
    }
  }
  step(dt, wind, t) {
    const { n, x, p, tg, tg0, pin, acc, cons, nc, idx, caps } = this; tg0.set(tg); this.targets();
    if (!this.started) { x.set(tg); p.set(tg); tg0.set(tg); this.started = true; }
    for (const c of caps) { c.pa.setFromMatrixPosition(c.a.matrixWorld); c.pb.setFromMatrixPosition(c.b.matrixWorld); }
    const SUB = this.sub, h = Math.min(dt, 1 / 30) / SUB, damp = 0.988, K = 2.4;
    const run = dt > 0 && Number.isFinite(dt);                     // 첫 프레임 dt=0·NaN·음수면 시간이 안 흐른 것: 풀지 않고 제자리(h=0 이면 (x-p)/(3h) 가 0/0)
    for (let s = 0; run && s < SUB; s++) {
      const f = (s + 1) / SUB;
      // 바람: 면이 바람을 받는 만큼 민다(면의 방향 · 상대 속도). 걸으면 맞바람도 저절로 생긴다
      acc.fill(0);
      for (let k = 0; k < idx.length; k += 3) {
        const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
        const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const ar = Math.hypot(nx, ny, nz); if (ar < 1e-9) continue; nx /= ar; ny /= ar; nz /= ar;
        const cx = (x[a] + x[b] + x[c]) / 3, cy = (x[a + 1] + x[b + 1] + x[c + 1]) / 3, cz = (x[a + 2] + x[b + 2] + x[c + 2]) / 3;
        const tur = 1 + 0.38 * Math.sin(t * 6.3 + cx * 2.1 + cz * 3.4) + 0.25 * Math.sin(t * 13.7 + cy * 4.3 - cz * 5.1), lat = 1.6 * Math.sin(t * 4.1 + cz * 6.0 + cx * 1.3);
        const wx = wind.x * tur - wind.y / (Math.hypot(wind.x, wind.y) + 1e-6) * lat, wy = wind.y * tur + wind.x / (Math.hypot(wind.x, wind.y) + 1e-6) * lat, wz = 0.6 * Math.sin(t * 5.3 + cx * 3.0);
        const rvx = wx - ((x[a] - p[a]) + (x[b] - p[b]) + (x[c] - p[c])) / (3 * h), rvy = wy - ((x[a + 1] - p[a + 1]) + (x[b + 1] - p[b + 1]) + (x[c + 1] - p[c + 1])) / (3 * h), rvz = wz - ((x[a + 2] - p[a + 2]) + (x[b + 2] - p[b + 2]) + (x[c + 2] - p[c + 2])) / (3 * h);
        const d = (rvx * nx + rvy * ny + rvz * nz) * K * ar * 620;       // 넓이에 비례. 620 = 천의 무게를 대신하는 값(가벼운 모직 한 겹쯤으로 맞춤)
        const fx = d * nx, fy = d * ny, fz = d * nz;
        acc[a] += fx; acc[a + 1] += fy; acc[a + 2] += fz; acc[b] += fx; acc[b + 1] += fy; acc[b + 2] += fz; acc[c] += fx; acc[c + 1] += fy; acc[c + 2] += fz;
      }
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        if (pin[i] > 0.9) { for (let c = 0; c < 3; c++) { p[j + c] = x[j + c]; x[j + c] = tg0[j + c] + (tg[j + c] - tg0[j + c]) * f; } continue; }
        for (let c = 0; c < 3; c++) { let a = acc[j + c] / 3; if (a > 120) a = 120; else if (a < -120) a = -120; if (c === 2) a -= 9.8;
          const v = (x[j + c] - p[j + c]) * damp; p[j + c] = x[j + c]; x[j + c] += v + a * h * h; }
      }
      for (let it = 0; it < 3; it++) {
        for (let k = 0; k < nc; k++) {
          const a = cons[k * 4] * 3, b = cons[k * 4 + 1] * 3, L = cons[k * 4 + 2], st = cons[k * 4 + 3];
          const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz); if (d < 1e-7) continue;
          const wa = pin[a / 3] > 0.9 ? 0 : 1, wb = pin[b / 3] > 0.9 ? 0 : 1, ws = wa + wb; if (ws === 0) continue;
          const e = (d - L) / d * st / ws; x[a] += dx * e * wa; x[a + 1] += dy * e * wa; x[a + 2] += dz * e * wa; x[b] -= dx * e * wb; x[b + 1] -= dy * e * wb; x[b + 2] -= dz * e * wb;
        }
        for (let i = 0; i < n; i++) {
          const j = i * 3, pw = pin[i];
          if (pw > 0 && pw <= 0.9) { const g = pw * 0.5; for (let c = 0; c < 3; c++) x[j + c] += (tg0[j + c] + (tg[j + c] - tg0[j + c]) * f - x[j + c]) * g; }
          if (pw > 0) continue;                                   // 고정된 윗단은 몸에 붙어 있어 충돌로 밀지 않는다
          for (const c of caps) {                                  // 몸통 캡슐 밖으로 밀어낸다
            const ax = c.pa.x, ay = c.pa.y, az = c.pa.z, bx = c.pb.x - ax, by = c.pb.y - ay, bz = c.pb.z - az, px = x[j] - ax, py = x[j + 1] - ay, pz = x[j + 2] - az;
            let u = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9); u = u < 0 ? 0 : u > 1 ? 1 : u;
            const qx = px - bx * u, qy = py - by * u, qz = pz - bz * u, d = Math.hypot(qx, qy, qz), r = c.r + 0.012;
            if (d < r && d > 1e-6) { const e = (r - d) / d; x[j] += qx * e; x[j + 1] += qy * e; x[j + 2] += qz * e; }
          }
          if (x[j + 2] < 0.03) x[j + 2] = 0.03;
        }
      }
    }
    this.posAttr.needsUpdate = true; this.geo.computeVertexNormals();
  }
}
