// 눈 세 겹, 불꽃·불티·빛무리, 눈안개. 시험 장면 main.js:30~31(씨앗 난수), :152~244 를 옮겼다. TDD 3절 표.
// 바뀐 것: 불자리 6개 → manifest 의 화로(fires)와 횃불(torches) 9개. 눈 상자는 화면 크기에 맞춰 키운다(logic/wind.js snowBox).
// 셰이더의 시간은 dt 를 쌓은 값(ctx.game.wind.t)만 쓴다.
import * as THREE from 'three';
import { GLSL_NOISE } from './cells.js';
import { snowBox, SNOW_BOX } from '../logic/wind.js';
import { LOOK } from './stage.js';

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const POINT_VERT_SNOW = `
attribute vec4 aRand; uniform vec3 uFocus, uBox, uWindOff, uChar; uniform float uTime, uPx, uStreak, uSpeed, uAlpha, uBandPhase, uGust, uZk; uniform vec2 uBandDir; uniform vec2 uSize; uniform vec3 uFirePos[6]; uniform float uFireI[6];
varying vec3 vCol; varying float vA, vRatio;
void main(){
  vec3 off = uWindOff * (0.75 + 0.5*aRand.x) * uSpeed; off.z -= uTime * (0.7 + 0.9*aRand.y) * uSpeed;
  vec3 sw = vec3(sin(uTime*(0.8 + aRand.z*1.7) + aRand.w*6.283), cos(uTime*(0.6 + aRand.x*1.3) + aRand.z*6.283), sin(uTime*(0.5 + aRand.y) + aRand.x*6.283)*0.4) * (0.12 + 0.28*aRand.y);
  vec3 rel = mod(position*uBox + off + sw - uFocus + uBox*0.5, uBox) - uBox*0.5, wp = uFocus + rel;
  vec3 e = abs(rel) / (uBox*0.5); float edge = 1.0 - smoothstep(0.86, 1.0, max(e.x, max(e.y, e.z)));
  vec3 col = vec3(0.44, 0.53, 0.66);
  for (int i = 0; i < 6; i++){ vec3 d = uFirePos[i] - wp; col += vec3(1.0, 0.46, 0.16) * uFireI[i] * (i < 4 ? 9.0 : 3.5) / (dot(d, d) + 1.5); }
  float size = mix(uSize.x, uSize.y, pow(aRand.w, 2.5)), streak = uStreak * uSpeed * (0.75 + 0.5*aRand.x); vRatio = size / (size + streak);
  // 바람에 실려 지나가는 짙고 옅은 눈발의 띠
  float band = 0.5 + 0.5 * sin(dot(wp.xy, uBandDir)*0.40 - uBandPhase) * sin(dot(wp.xy, vec2(-uBandDir.y, uBandDir.x))*0.23 + uBandPhase*0.31 + wp.z*0.25);
  vCol = col; vA = uAlpha * edge * (0.30 + 0.70*aRand.z) * (0.35 + 1.15*band) * pow(vRatio, 0.40) * (0.62 + 0.62*uGust);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  { vec4 cc = projectionMatrix * viewMatrix * vec4(uChar, 1.0); vec2 dd = (gl_Position.xy / gl_Position.w - cc.xy / cc.w) * vec2(1.777, 1.0);   // 인물 앞을 지나는 눈발은 옅게
    vA *= mix(0.22, 1.0, smoothstep(0.07 * uZk, 0.24 * uZk, length(dd))); }
  gl_PointSize = max((size + streak) * uPx, 1.8);
}`;
const POINT_FRAG_SNOW = `
uniform float uAng, uSoft; varying vec3 vCol; varying float vA, vRatio;
void main(){
  vec2 q = gl_PointCoord*2.0 - 1.0; float c = cos(uAng), s = sin(uAng); q = vec2(c*q.x + s*q.y, -s*q.x + c*q.y);
  float r = length(vec2(q.x, q.y / vRatio)), a = 1.0 - smoothstep(uSoft, 1.0, r);
  if (a < 0.004) discard; gl_FragColor = vec4(vCol, a * vA);
}`;

// lp = 활성 광원 6개(Vector3, cells 와 같은 배열), pits = [{pos:[x,y,z], scale, group: 묶음 번호}] 불꽃이 보이는 자리 9개
export function createFx(scene, camera, lp, pits) {
  const rnd = mulberry(20261206);
  const box = new THREE.Vector3(...SNOW_BOX), fireI = [1, 1, 1, 1, 1, 1];
  function snowLayer(count, sizeMin, sizeMax, alpha, speedMul, soft) {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(count * 3), r4 = new Float32Array(count * 4);
    for (let i = 0; i < count * 3; i++) seed[i] = rnd(); for (let i = 0; i < count * 4; i++) r4[i] = rnd();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(r4, 4));
    const u = { uFocus: { value: new THREE.Vector3() }, uBox: { value: box }, uWindOff: { value: new THREE.Vector3() }, uTime: { value: 0 }, uPx: { value: 1 }, uStreak: { value: 0 }, uGust: { value: 0 }, uBandDir: { value: new THREE.Vector2(1, 0) }, uBandPhase: { value: 0 },
      uAng: { value: 0 }, uFirePos: { value: lp }, uFireI: { value: fireI }, uSize: { value: new THREE.Vector2(sizeMin, sizeMax) }, uAlpha: { value: alpha }, uSpeed: { value: speedMul }, uSoft: { value: soft }, uChar: { value: new THREE.Vector3() }, uZk: { value: 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.NormalBlending, vertexShader: POINT_VERT_SNOW, fragmentShader: POINT_FRAG_SNOW });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 20; scene.add(pts); return { pts, u, count };
  }
  // 눈 겹(config.view.look.snow.layers, T14): 작은 눈 수·알파·빠르기를 줄이고 큰 눈송이는 거의 뺐다(화면 전체가 흐르는 자극을 줄인다). 수가 0 인 겹은 만들지 않는다
  const SNOW = LOOK.snow.layers.filter((l) => l.count > 0).map((l) => snowLayer(l.count, l.size[0], l.size[1], l.alpha, l.speed, l.soft));

  // 화롯불·횃불: 불꽃, 불티, 빛무리. 자리마다 불꽃 70, 불티 26, 빛무리 1
  const NP = pits.length, PIT = pits.map((p) => new THREE.Vector4(p.pos[0], p.pos[1], p.pos[2], p.scale));
  const pitFlick = new Array(NP).fill(1);
  const fireU = { uTime: { value: 0 }, uPx: { value: 1 }, uPit: { value: PIT }, uFlick: { value: pitFlick }, uWindVel: { value: new THREE.Vector3() } };
  const N_FL = 70, N_EM = 26, N_GL = 1, per = N_FL + N_EM + N_GL, n = per * NP, pos = new Float32Array(n * 3), sd = new Float32Array(n * 4), kd = new Float32Array(n * 2);
  for (let p = 0, i = 0; p < NP; p++) for (let j = 0; j < per; j++, i++) { for (let c = 0; c < 4; c++) sd[i * 4 + c] = rnd(); kd[i * 2] = p; kd[i * 2 + 1] = j < N_FL ? 0 : j < N_FL + N_EM ? 1 : 2; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); fg.setAttribute('aSeed', new THREE.BufferAttribute(sd, 4)); fg.setAttribute('aKind', new THREE.BufferAttribute(kd, 2));
  const fm = new THREE.ShaderMaterial({ uniforms: fireU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
attribute vec4 aSeed; attribute vec2 aKind; uniform float uTime, uPx; uniform vec4 uPit[${NP}]; uniform float uFlick[${NP}]; uniform vec3 uWindVel;
varying vec3 vCol; varying float vA; varying float vK;
void main(){
  int pi = int(aKind.x + 0.5); vec4 pit = uPit[0]; float fl = uFlick[0];
  for (int i = 0; i < ${NP}; i++) if (i == pi) { pit = uPit[i]; fl = uFlick[i]; }
  vec4 s = aSeed; float sc = pit.w, size; vec3 wp; vK = aKind.y;
  if (aKind.y < 0.5) {                                     // 불꽃
    float life = mix(0.50, 0.95, s.x), age = fract(uTime / life + s.y);
    vec2 ring = (s.zw - 0.5) * 0.44 * sc * (1.0 - 0.6*age);
    float h = age * mix(0.70, 1.25, s.x) * sc * (0.72 + 0.36*fl);
    vec3 lean = uWindVel * 0.030 * age * age * sc;
    vec3 wob = vec3(sin(uTime*8.0 + s.w*31.0), cos(uTime*6.5 + s.z*27.0), 0.0) * 0.05 * age * sc;
    wp = pit.xyz + vec3(ring, h) + lean + wob; size = mix(0.38, 0.10, age) * sc;
    vCol = mix(vec3(1.0, 0.80, 0.40), vec3(1.0, 0.28, 0.04), smoothstep(0.0, 0.7, age)) * mix(1.0, 0.3, smoothstep(0.6, 1.0, age)) * 1.25;
    vA = sin(3.14159 * pow(age, 0.6)) * 0.30 * fl;
  } else if (aKind.y < 1.5) {                              // 불티
    float life = mix(1.4, 3.2, s.x), age = fract(uTime / life + s.y), tt = age * life;
    vec3 drift = uWindVel * (0.20 + 0.35*s.z) * tt * 0.42;
    wp = pit.xyz + vec3((s.zw - 0.5) * 0.3 * sc, 0.25 + tt * (0.55 + 0.6*s.w)) + drift + vec3(sin(uTime*3.0 + s.x*40.0), cos(uTime*2.3 + s.y*40.0), 0.0) * 0.14 * age;
    size = mix(0.036, 0.020, age);
    vCol = vec3(1.0, 0.52, 0.16) * (2.2 + sin(uTime*21.0 + s.x*50.0) * 1.0);
    vA = (1.0 - smoothstep(0.5, 1.0, age)) * smoothstep(0.0, 0.06, age) * step(s.z, 0.25 + 0.75*fl);
  } else {                                                 // 빛무리
    wp = pit.xyz + vec3(0.0, 0.0, 0.45*sc); size = 3.4 * sc; vCol = vec3(1.0, 0.42, 0.13); vA = 0.085 * fl * fl;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); gl_PointSize = max(size * uPx, 1.6);
}`,
    fragmentShader: `
varying vec3 vCol; varying float vA; varying float vK;
void main(){ float r = length(gl_PointCoord*2.0 - 1.0), a = vK > 1.5 ? pow(max(1.0 - r, 0.0), 2.2) : (1.0 - smoothstep(0.0, 1.0, r)); a *= a; if (a * vA < 0.002) discard; gl_FragColor = vec4(vCol, a * vA); }` });
  const fire = new THREE.Points(fg, fm); fire.frustumCulled = false; fire.renderOrder = 10; scene.add(fire);

  // 공중을 쓸고 가는 눈안개: 바람 방향으로 흐르는 얇은 막. 카메라에 붙인다
  const hazeU = { uOff: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uPhase: { value: 0 }, uGust: { value: 0 }, uHalf: { value: new THREE.Vector2(1, 1) } };
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: hazeU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec2 uOff, uDir, uHalf; uniform float uPhase, uGust;
${GLSL_NOISE}
void main(){ vec2 p = uOff + (vUv - 0.5) * 2.0 * uHalf; float al = dot(p, uDir), ac = dot(p, vec2(-uDir.y, uDir.x));
  float n1 = fbm(vec2(al*0.17 - uPhase*0.17, ac*0.95)), n2 = fbm(vec2(al*0.06 - uPhase*0.085 + 40.0, ac*0.32 + 7.0));
  float a = smoothstep(0.46, 0.86, n1) * 0.55 + smoothstep(0.40, 0.82, n2) * 0.45;
  gl_FragColor = vec4(0.47, 0.57, 0.71, a * (0.020 + 0.075*uGust)); }` }));
  haze.position.set(0, 0, -(camera.near + 1)); haze.frustumCulled = false; haze.renderOrder = 30; camera.add(haze);

  return { SNOW, box, fireI, fireU, pitFlick, pits, hazeU, haze, fire, hazePhase: 0, snowOff: [0, 0], snowPhase: 0 };
}

// 품질 단계(T16): 눈 겹마다 앞에서부터 count × snow 개만 그린다(씨앗이 고른 난수라 앞쪽 일부도 고르게 퍼져 있다). 도형은 다시 만들지 않는다.
export function setFxQuality(fx, tier) {
  for (const s of fx.SNOW) s.pts.geometry.setDrawRange(0, Math.max(1, Math.round(s.count * Math.min(1, tier.snow))));
}

// 스텝마다: 눈이 밀린 거리·눈 띠 위상·눈안개 위상을 dt 로 쌓는다. 화면에서 본 바람의 방향과 빠르기는 시험 main.js:326 식이다.
// 눈이 타는 바람은 돌풍 몫을 gust_k 배로 누른 것이다(T14): 평균 빠르기 wind_mean_mps 는 두고 돌풍에 따른 가속·감속 폭만 줄인다. 방향은 바람 그대로.
// 다시 하기(바람 시간 0)에서 쌓은 값을 0 으로 돌린다.
export function stepFx(fx, st, wind, dt) {
  const { RIGHT, UP } = st, sn = LOOK.snow, fall = 1.25;
  if (wind.t === 0) { fx.snowOff = [0, 0]; fx.snowPhase = 0; }
  const v = sn.wind_mean_mps + (wind.spd - sn.wind_mean_mps) * sn.gust_k, wv = [Math.cos(wind.wa) * v, Math.sin(wind.wa) * v];
  fx.snowOff[0] += wv[0] * dt; fx.snowOff[1] += wv[1] * dt; fx.snowPhase += v * dt;
  const sx = wv[0] * RIGHT.x + wv[1] * RIGHT.y, sy = -(wv[0] * UP.x + wv[1] * UP.y - fall * UP.z), sv = Math.hypot(sx, sy);
  fx.hazePhase += sv * dt * 1.25;
  fx.screenWind = { sx, sy, sv, ang: Math.atan2(sy, sx), streak: sv * 0.014 };
}

// 그리기 전마다: 카메라·바람·깜빡임을 넘긴다. char = 인물 앞 눈발을 옅게 할 자리(세계 좌표), zoom = 게임 배율.
export function updateFx(fx, st, wind, char, zoom) {
  const { camera, FWD } = st, w = fx.screenWind, t = wind.t, f = wind.flicker;
  const center = new THREE.Vector3().copy(camera.position).addScaledVector(FWD, 120);
  fx.box.set(...snowBox(st.vw, st.baseViewM));
  for (let i = 0; i < 6; i++) fx.fireI[i] = f[Math.min(i, 4)]; // 횃불 둘은 torch 묶음의 깜빡임을 같이 쓴다(시험 main.js:328)
  for (const s of fx.SNOW) {
    const u = s.u;
    u.uPx.value = st.pxPerM; u.uZk.value = (zoom * 0.85) / 1.15; // 시험 장면의 확대 = 게임 배율 × 0.85(TDD 1.1절)
    u.uChar.value.copy(char); u.uTime.value = t; u.uWindOff.value.set(fx.snowOff[0], fx.snowOff[1], 0); u.uFocus.value.copy(center);
    u.uAng.value = w.ang; u.uStreak.value = w.streak; u.uGust.value = wind.gust; u.uBandDir.value.set(Math.cos(wind.wa), Math.sin(wind.wa)); u.uBandPhase.value = fx.snowPhase * 0.40;
  }
  fx.haze.scale.set(st.vw, st.vh, 1);
  fx.hazeU.uHalf.value.set(st.vw / 2, st.vh / 2); fx.hazeU.uOff.value.set(st.cu, st.cv); fx.hazeU.uDir.value.set(w.sx / w.sv, -w.sy / w.sv);
  fx.hazeU.uPhase.value = fx.hazePhase; fx.hazeU.uGust.value = wind.gust;
  fx.fireU.uTime.value = t; fx.fireU.uPx.value = st.pxPerM; fx.fireU.uWindVel.value.set(wind.vec[0], wind.vec[1], wind.vec[2]);
  for (let i = 0; i < fx.pits.length; i++) fx.pitFlick[i] = f[fx.pits[i].group];
}
