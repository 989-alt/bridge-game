// 그림자 지도, 빛 탐침, 인물 재질. 시험 장면의 lighting.js 를 그대로 옮기고 활성 광원 바꾸기(moveLights)만 더했다. TDD 3절 표, 3.1절.
// ① 빛 탐침: 배경 그림의 바닥 밝기(빛마다)를 읽은 표(probe.json) → 그 자리에서 각 빛이 얼마나 센지 되짚는다.
// ② 그림자 지도: 빛마다 인물·천을 그 빛의 눈으로 찍어 둔다 → 배경(깊이로 되살린 표면)과 인물 자신에게 실루엣 그림자를 드리운다.
// ③ 인물 재질: 탐침으로 되짚은 빛 + 그림자 + 천 비침·가장자리 빛 + 어깨에 쌓인 눈.
import * as THREE from 'three';

export const SH_RANGE = 40, SH_TILE = 512, N_LIGHT = 7;      // 0~3 화롯불, 4~5 횃불, 6 달

// 그림자 지도를 읽는 GLSL(배경판·인물이 함께 쓴다)
export const GLSL_SHADOW = `
uniform sampler2D uShAtlas; uniform mat4 uShM[7]; uniform vec4 uShP[7]; uniform vec2 uShS[7];   // uShP: xyz 빛 자리(달은 카메라 자리), w 광원 반지름 · uShS: x 1 m 가 차지하는 uv(점광은 거리 1 m 에서), y 켜짐
uniform vec3 uShDir;
const vec2 PD[12] = vec2[12](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621), vec2(0.962,-0.195), vec2(0.473,-0.480),
  vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064), vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float shTap(int i, vec2 uv){ int cx = i - (i / 4) * 4, cy = i / 4;
  return texture2D(uShAtlas, (vec2(float(cx), float(cy)) + clamp(uv, 0.004, 0.996)) * vec2(0.25, 0.5)).r; }
// 1 = 빛을 다 받음, 0 = 완전히 가려짐. 가린 물체에서 멀수록 가장자리가 퍼진다(광원이 크기를 가지므로)
float shadowLight(int i, vec3 P, float rnd, float biasM, float srMax){
  if (uShS[i].y < 0.5) return 1.0;
  vec4 q = uShM[i] * vec4(P, 1.0); if (q.w <= 0.0) return 1.0;
  vec2 uv = q.xy / q.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 1.0;
  float dm = i == 6 ? dot(P - uShP[6].xyz, uShDir) : length(P - uShP[i].xyz), dr = dm / ${SH_RANGE.toFixed(1)}, bias = biasM / ${SH_RANGE.toFixed(1)};
  float upm = i == 6 ? uShS[i].x : uShS[i].x / max(dm, 0.3);                       // 받는 자리에서 1 m 가 차지하는 uv
  float a = rnd * 6.2831853, ca = cos(a), sa = sin(a); mat2 rot = mat2(ca, -sa, sa, ca);
  float sr = clamp(uShP[i].w * upm * 1.6, 0.003, srMax), sz = 0.0, nb = 0.0;
  for (int k = 0; k < 12; k += 2) { float z = shTap(i, uv + rot * PD[k] * sr); if (z < dr - bias) { sz += z; nb += 1.0; } }
  if (nb < 0.5) return 1.0;
  float zb = sz / nb, pen = uShP[i].w * (dr - zb) / max(zb, 0.002);              // 반그림자 폭(m)
  float fr = clamp(pen * upm, 0.0025, srMax * 1.4), lit = 0.0;
  for (int k = 0; k < 12; k++) lit += step(dr - bias, shTap(i, uv + rot * PD[k] * fr));
  return lit / 12.0;
}`;

// 빛 탐침을 읽는 GLSL: 바닥 밝기 → 광원 세기(바닥 반사율 uRhoG 로 나눠 되짚는다)
export const GLSL_PROBE = `
uniform sampler2D uProbe; uniform vec2 uPrO, uPrN; uniform float uPrCell, uRhoG; uniform vec3 uLp[6]; uniform float uFlick[6]; uniform vec3 uMoonTo;
vec3 probe(int layer, vec2 xy){ vec2 g = clamp((xy - uPrO) / uPrCell, vec2(0.0), uPrN - 1.0);
  return texture2D(uProbe, vec2((g.x + 0.5) / uPrN.x, (float(layer) * uPrN.y + g.y + 0.5) / (uPrN.y * 8.0))).rgb; }
// 그 자리 바닥에서 본 빛 i 의 '거리 제곱 × 조도' = 세기. 바닥이 받은 만큼만 준다(그림에 그려진 그늘도 따라간다)
float geoW(int i, vec2 xy){ vec3 v = uLp[i] - vec3(xy, 0.0); float d2 = dot(v, v); return max(v.z * inversesqrt(d2), 0.25) / d2; }
vec3 lightI(int i, vec2 xy){
  if (i < 4) return 3.14159265 * probe(i, xy) / (uRhoG * geoW(i, xy)) * uFlick[i];
  return 3.14159265 * probe(4, xy) / (uRhoG * (geoW(4, xy) + geoW(5, xy))) * uFlick[4];
}
vec3 moonE(vec2 xy){ return 3.14159265 * probe(5, xy) / (uRhoG * max(uMoonTo.z, 0.2)); }`;

export function makeProbeTexture(j) {
  const nL = j.layers.length, W = j.nx, H = j.ny * nL, a = new Uint16Array(W * H * 4);
  for (let l = 0; l < nL; l++) for (let y = 0; y < j.ny; y++) for (let x = 0; x < j.nx; x++) {
    const o = ((l * j.ny + y) * W + x) * 4, v = j.data[l][y][x];
    a[o] = THREE.DataUtils.toHalfFloat(v[0]); a[o + 1] = THREE.DataUtils.toHalfFloat(v[1]); a[o + 2] = THREE.DataUtils.toHalfFloat(v[2]); a[o + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, uniforms: { uProbe: { value: t }, uPrO: { value: new THREE.Vector2(j.x0, j.y0) }, uPrN: { value: new THREE.Vector2(j.nx, j.ny) }, uPrCell: { value: j.cell } } };
}

const SKIN_VERT = `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 aOff;                       // 옷자락이 뼈 자리에서 벗어난 만큼(세계 좌표, garment.js). 없는 메시는 0
varying vec3 vPw, vNw; varying vec2 vUv2;
void main(){
  vUv2 = uv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 wp = modelMatrix * vec4(transformed, 1.0); wp.xyz += aOff; vPw = wp.xyz; vNw = normalize(mat3(modelMatrix) * objectNormal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export class ShadowRig {
  // tile = 빛 하나의 그림자 지도 한 변(화소). 품질 단계(T16)가 정한다. 없으면 SH_TILE
  constructor(lightPos, moonTo, radii, tile = SH_TILE) {
    this.lp = lightPos; this.moonTo = moonTo.clone().normalize(); this.tile = tile;
    this.atlas = new THREE.WebGLRenderTarget(tile * 4, tile * 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.atlas.scissorTest = true;
    this.cams = lightPos.map(() => new THREE.PerspectiveCamera(60, 1, 0.15, SH_RANGE)); this.cams.push(new THREE.OrthographicCamera(-4, 4, 4, -4, 0.5, SH_RANGE));
    for (const c of this.cams) c.layers.set(1);
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uL: { value: new THREE.Vector4() }, uO: { value: new THREE.Vector3() } }, vertexShader: SKIN_VERT,
      fragmentShader: `uniform vec4 uL; uniform vec3 uO; varying vec3 vPw; void main(){ float d = uL.w < 0.5 ? length(vPw - uL.xyz) : dot(vPw - uO, uL.xyz); gl_FragColor = vec4(d / ${SH_RANGE.toFixed(1)}, 0.0, 0.0, 1.0); }` });
    this.uniforms = { uShAtlas: { value: this.atlas.texture }, uShM: { value: Array.from({ length: N_LIGHT }, () => new THREE.Matrix4()) },
      uShP: { value: lightPos.map((p, i) => new THREE.Vector4(p.x, p.y, p.z, radii[i])).concat([new THREE.Vector4(0, 0, 0, radii[N_LIGHT - 1])]) },
      uShS: { value: Array.from({ length: N_LIGHT }, () => new THREE.Vector2(1, 0)) }, uShDir: { value: this.moonTo.clone().negate() } };
    this.white = new THREE.Color(1, 1, 1); this.old = new THREE.Color(); this.tmp = new THREE.Vector3(); this.m = new THREE.Matrix4();
  }
  // 품질 단계가 바뀔 때(T16). 셰이더는 그림 안 비율(uv)로 읽으므로 크기만 바꾼다
  setTile(tile) {
    if (tile === this.tile) return;
    this.tile = tile; this.atlas.setSize(tile * 4, tile * 2);
  }
  // 활성 광원이 바뀌면 lightPos(같은 Vector3 들)를 고친 뒤 부른다. 그림자의 빛 자리를 따라 옮긴다(TDD 3.1절).
  moveLights() {
    const P = this.uniforms.uShP.value;
    for (let i = 0; i < N_LIGHT - 1; i++) { P[i].x = this.lp[i].x; P[i].y = this.lp[i].y; P[i].z = this.lp[i].z; }
  }
  // casters: [{c: Vector3(몸 가운데), r: 반지름 m}]
  update(casters) {
    const U = this.uniforms, t = this.tmp;
    for (let i = 0; i < N_LIGHT - 1; i++) {
      const L = this.lp[i], cam = this.cams[i]; let n = 0; t.set(0, 0, 0);
      for (const k of casters) if (k.c.distanceTo(L) < 14) { t.add(k.c); n++; }
      if (!n) { U.uShS.value[i].y = 0; continue; }
      t.multiplyScalar(1 / n); cam.position.copy(L); cam.up.set(0, 0, 1); cam.lookAt(t); cam.updateMatrixWorld(true);
      const dir = t.clone().sub(L).normalize(); let half = 0.12;
      for (const k of casters) { const v = k.c.clone().sub(L), d = v.length(); if (d >= 14) continue; half = Math.max(half, Math.acos(Math.min(1, Math.max(-1, v.dot(dir) / d))) + Math.asin(Math.min(1, k.r / Math.max(d, k.r)))); }
      half = Math.min(half * 1.15, 1.3); cam.fov = half * 2 * 180 / Math.PI; cam.updateProjectionMatrix();
      U.uShM.value[i].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uShS.value[i].set(1 / (2 * Math.tan(half)), 1);
    }
    const cam = this.cams[N_LIGHT - 1]; let n = 0, ext = 1.5; t.set(0, 0, 0);
    for (const k of casters) { t.add(k.c); n++; }
    if (!n) { U.uShS.value[N_LIGHT - 1].y = 0; return; }
    t.multiplyScalar(1 / n); for (const k of casters) ext = Math.max(ext, k.c.distanceTo(t) + k.r + 0.6);
    cam.left = cam.bottom = -ext; cam.right = cam.top = ext; cam.updateProjectionMatrix(); cam.position.copy(t).addScaledVector(this.moonTo, 20); cam.up.set(0, 0, 1); cam.lookAt(t); cam.updateMatrixWorld(true);
    U.uShM.value[N_LIGHT - 1].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uShS.value[N_LIGHT - 1].set(1 / (2 * ext), 1);
    U.uShP.value[N_LIGHT - 1].x = cam.position.x; U.uShP.value[N_LIGHT - 1].y = cam.position.y; U.uShP.value[N_LIGHT - 1].z = cam.position.z;
  }
  render(renderer, scene) {
    const U = this.uniforms, prevT = renderer.getRenderTarget(), prevO = scene.overrideMaterial, prevA = renderer.getClearAlpha(); renderer.getClearColor(this.old);
    renderer.setClearColor(this.white, 1); scene.overrideMaterial = this.mat;
    for (let i = 0; i < N_LIGHT; i++) {
      if (U.uShS.value[i].y < 0.5) continue;
      const T = this.tile, x = (i % 4) * T, y = Math.floor(i / 4) * T; this.atlas.viewport.set(x, y, T, T); this.atlas.scissor.set(x, y, T, T);
      if (i < N_LIGHT - 1) this.mat.uniforms.uL.value.set(this.lp[i].x, this.lp[i].y, this.lp[i].z, 0);
      else { const d = U.uShDir.value; this.mat.uniforms.uL.value.set(d.x, d.y, d.z, 1); this.mat.uniforms.uO.value.copy(this.cams[i].position); }
      renderer.setRenderTarget(this.atlas); renderer.clear(); renderer.render(scene, this.cams[i]);
    }
    scene.overrideMaterial = prevO; renderer.setRenderTarget(prevT); renderer.setClearColor(this.old, prevA);
  }
}

// 인물·천 재질. shared = 탐침·그림자·빛 자리 유니폼(배경판과 같은 객체를 나눠 쓴다)
export function charMaterial(shared, opt) {
  const u = Object.assign({}, shared, {
    map: { value: opt.map }, uUvScale: { value: opt.uvScale || 1 }, uGain: { value: opt.gain ?? 1 }, uGamma: { value: opt.gamma ?? 1 }, uSat: { value: opt.sat ?? 1 },
    uWrap: { value: opt.wrap ?? 0.18 }, uSheen: { value: opt.sheen ?? 0.25 }, uTrans: { value: opt.trans ?? 0 }, uSnow: { value: opt.snow ?? 0.5 }, uTint: { value: new THREE.Color(opt.tint ?? 0xffffff) },
    uHero: { value: opt.hero ?? 0 }, uRimC: { value: opt.rimc ?? 0 }, uDespeck: { value: opt.despeck ?? 0 }, uCavity: { value: opt.cavity ?? 0 },
  });
  return new THREE.ShaderMaterial({ uniforms: u, side: opt.twoSided ? THREE.DoubleSide : THREE.FrontSide, vertexShader: SKIN_VERT, fragmentShader: `
uniform sampler2D map; uniform float uUvScale, uGain, uGamma, uSat, uWrap, uSheen, uTrans, uSnow, uSkyFill, uBounce, uExpo; uniform float uHero, uRimC, uDespeck, uCavity; uniform vec3 uTint, uFwd;
varying vec3 vPw, vNw; varying vec2 vUv2;
${GLSL_SHADOW}
${GLSL_PROBE}
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1.0,0.0)), f.x), mix(h21(i+vec2(0.0,1.0)), h21(i+vec2(1.0,1.0)), f.x), f.y); }
void main(){
  vec3 N = normalize(vNw); if (!gl_FrontFacing) N = -N;
  vec3 V = -uFwd; vec2 xy = vPw.xy; float rnd = ign(gl_FragCoord.xy);
  const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
  vec3 fine = texture2D(map, vUv2 * uUvScale, -0.8).rgb, base = texture2D(map, vUv2 * uUvScale, 3.2).rgb; float lf = dot(fine, LW), lb = dot(base, LW) + 1e-4;
  float cf = (max(fine.r, max(fine.g, fine.b)) - min(fine.r, min(fine.g, fine.b))) / (lf + 0.02), cb = (max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b))) / (lb + 0.02);
  float speck = smoothstep(1.25, 2.1, lf / lb) * smoothstep(0.0, 0.35, cb - cf) * uDespeck;          // 주변보다 훨씬 밝고 색이 빠진 점 = 그려진 눈 얼룩
  fine = mix(fine, base * min(lf / lb, 1.25), speck);
  fine *= pow(clamp(dot(fine, LW) / lb, 0.35, 1.0), uCavity);                                      // 주름·겹친 곳은 더 깊게
  vec3 alb = pow(fine, vec3(uGamma)) * uGain * uTint; float l = dot(alb, LW);
  alb = clamp(mix(vec3(l), alb, uSat), 0.0, 0.9);
  // 위를 보는 면에 쌓인 눈(어깨·두건·팔 위)
  float sn = smoothstep(0.50, 0.92, N.z) * smoothstep(0.35, 0.75, vn(vUv2 * uUvScale * 340.0) * 0.6 + vn(vPw.xy * 23.0 + vPw.z * 7.0) * 0.5) * uSnow;
  alb = mix(alb, vec3(0.62, 0.66, 0.72), sn);
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 col = vec3(0.0), fireUp = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 Lv = uLp[i] - vPw; float d2 = max(dot(Lv, Lv), 0.09); vec3 L = Lv * inversesqrt(d2); float ndl = dot(N, L);
    vec3 E = lightI(i, xy) / d2; if (i >= 4) E *= 1.0;
    float sh = shadowLight(i, vPw + N * 0.04, rnd, 0.05 + 0.06 * (1.0 - clamp(ndl, 0.0, 1.0)), 0.010);
    float diff = clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0);
    col += alb * 0.31830989 * E * diff * sh;
    col += E * 0.31830989 * uSheen * rim * clamp(ndl + 0.35, 0.0, 1.0) * sh * mix(alb, vec3(1.0), 0.06);      // 모직 가장자리 빛(옷 색을 띤다 — 흰빛을 섞으면 붉은 옷이 분홍이 된다)
    if (uTrans > 0.0) col += alb * 0.31830989 * E * uTrans * clamp(-ndl, 0.0, 1.0) * shadowLight(i, vPw + L * 0.10, rnd, 0.05, 0.010);   // 얇은 천을 비쳐 나온 빛
  }
  { vec3 L = uMoonTo; float ndl = dot(N, L); vec3 E = moonE(xy); float sh = shadowLight(6, vPw + N * 0.04, rnd, 0.05 + 0.06 * (1.0 - clamp(ndl, 0.0, 1.0)), 0.008);
    col += alb * 0.31830989 * E * clamp((ndl + uWrap) / (1.0 + uWrap), 0.0, 1.0) * sh;
    col += E * 0.31830989 * uSheen * 0.8 * rim * clamp(ndl + 0.35, 0.0, 1.0) * sh * mix(alb, vec3(1.0), 0.06);
    if (uTrans > 0.0) col += alb * 0.31830989 * E * uTrans * clamp(-ndl, 0.0, 1.0) * shadowLight(6, vPw + L * 0.10, rnd, 0.05, 0.008);
    // 하늘 채움빛(달빛 색) + 바닥에서 튀어 오른 빛
    vec3 ground = 3.14159265 * (probe(0, xy) * uFlick[0] + probe(1, xy) * uFlick[1] + probe(2, xy) * uFlick[2] + probe(3, xy) * uFlick[3] + probe(4, xy) * uFlick[4] + probe(5, xy) + probe(6, xy));
    vec3 sky = 3.14159265 * probe(6, xy) / uRhoG + E * uSkyFill;
    float up = N.z * 0.5 + 0.5; col += alb * 0.31830989 * (sky * up * up + ground * uBounce * (1.0 - up));
    // 주인공 빛: 카메라 쪽 위에서 비추는 주광 — 탑다운 게임이 어두운 배경에서 인물을 읽히게 하려고 쓰는 방식. 장면이 이미 밝은 곳(불 옆)에서는 줄인다
    vec3 Rt = normalize(cross(uFwd, vec3(0.0, 0.0, 1.0))), Lh = normalize(V * 0.70 + vec3(0.0, 0.0, 0.62) - Rt * 0.34);
    float dark = 1.0 - smoothstep(0.05, 0.45, dot(ground, vec3(0.3333))), hd = clamp((dot(N, Lh) + 0.28) / 1.28, 0.0, 1.0);
    col += alb * 0.31830989 * uHero * mix(0.45, 1.0, dark) * vec3(1.0, 0.90, 0.76) * hd * hd;
    // 실루엣 테두리빛: 카메라 반대쪽 위에서 넘어오는 찬 빛 — 어두운 바닥에서 윤곽이 끊기지 않게
    col += mix(alb, vec3(1.0), 0.15) * 0.31830989 * uRimC * vec3(0.62, 0.76, 1.0) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4) * clamp(N.z * 0.7 + 0.6, 0.0, 1.0); }
  { float lc = dot(col, vec3(0.2126, 0.7152, 0.0722)) * uExpo * 1.08 + 1e-5; col *= uExpo * 1.08 * (1.0 - exp(-lc)) / lc; col = min(col, vec3(1.0)); }   // 밝기만 누르고 색 비율은 지킨다(채널마다 누르면 채도가 빠진다) // 밝은 쪽을 눌러 준다 — 배경 그림은 이미 눌린 그림이라, 인물만 선형으로 두면 불 옆에서 하얗게 뜬다
  gl_FragColor = vec4(col, 1.0);
}` });
}
