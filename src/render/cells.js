// 배경 조각. manifest.json 의 조각마다 사각형을 화면 좌표 (u, v) 의 제자리에 붙이고, 깊이에서 세계 좌표를 되찾아 빛 식과 그림자를 입힌다.
// 시험 장면 main.js:51~66(재료), :78~134(배경판 셰이더)를 조각용으로 옮겼다. TDD 1.2절, 3.2절, 4.5절.
// 셰이더는 한 벌이다. 조각마다 다른 것은 그림 세 장과 u0, v0, size_m 뿐이다. 먼 조각(depth·light 가 null)은 가장 먼 깊이로 쓰고 빛 식을 건너뛴다.
import * as THREE from 'three';
import { GLSL_SHADOW } from './lighting.js';
import { AO_SLOTS } from '../logic/cull.js';
import { LOOK } from './stage.js';


export const GLSL_NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), f.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }`;

// 읽은 그림의 설정. 색 그림(srgb)은 config view.look.mipmap 이 참이면 작은 그림 단계(mipmap)를 만든다(T14):
// 0.6배 이하로 줄여 그릴 때 돌바닥 무늬가 스크롤마다 반짝이던 것을 막는다. 빛 몫 그림은 낮은 주파수라 그대로 둔다(TDD 3.2절).
export function prepTexture(t, srgb) {
  const mip = !!(srgb && LOOK.mipmap);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// 깊이: 리틀엔디언 uint16, px² 개, 위 행부터 → 0~1 실수 그림(시험 main.js:59~62).
export function depthTexture(buf, px, floatLinear) {
  const d = new Uint16Array(buf), f = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) f[i] = d[i] / 65535;
  const t = new THREE.DataTexture(f, px, px, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = floatLinear ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

const FRAG = (PAR) => `
varying vec2 vUv;
uniform sampler2D uColor, uDepth, uLight;
uniform vec3 uRight, uUp, uFwd, uMoonTo, uCell, uPx; uniform vec2 uEnc, uWindDir;
uniform float uRefW, uBias, uTime, uGust, uWindPhase, uNear; uniform float uFlick[6]; uniform vec3 uLp[6];
uniform vec3 uFogCol; uniform vec2 uFogZ, uDarkZ, uParZ, uCamUV, uCrush, uKeepHi, uFarTeal, uFarDark, uParEdge, uNearGate; uniform float uFogMix, uDarkMin, uFarZ, uMipBias;
uniform vec4 uPar[${PAR}]; uniform vec3 uParCol[${PAR}]; uniform vec2 uParDrift[${PAR}]; uniform int uParN;
${GLSL_NOISE}
${GLSL_SHADOW}
uniform vec4 uAO[${AO_SLOTS}]; uniform float uAOr[${AO_SLOTS}];
// 가장자리 반 화소 안쪽까지만 읽는다(이음매, TDD 3.2절)
vec2 inner(vec2 uv, float px){ float h = 0.5 / px; return clamp(uv, vec2(h), vec2(1.0 - h)); }
// 빛 몫 그림은 묶음 6개를 3×2 로 붙인 한 장이다. 묶음 k 는 k%3 열, k/3 행이고 0행이 위다
vec3 share(int k, vec2 uv){ vec2 q = inner(uv, uPx.y); float c = float(k - (k / 3) * 3), r = float(k / 3);
  return texture2D(uLight, vec2((c + q.x) / 3.0, (1.0 - r + q.y) / 2.0)).rgb; }
void main(){
  float d01 = uNear > 0.5 ? texture2D(uDepth, inner(vec2(vUv.x, 1.0 - vUv.y), uPx.z)).r : 1.0;
  vec3 P = uRight * (uCell.x + vUv.x * uCell.z) + uUp * (uCell.y + vUv.y * uCell.z) + uFwd * (uRefW + mix(uEnc.x, uEnc.y, d01));
  vec3 col = texture2D(uColor, inner(vUv, uPx.x), uMipBias).rgb; // 밉맵 단계를 mip_bias 만큼 당겨 줄인 그림이 덜 흐리게(T14)
  if (uNear > 0.5) {
    vec3 Ps = P + vec3(0.0, 0.0, 0.03), k = vec3(1.0), sv; float rnd = ign(gl_FragCoord.xy);
    sv = share(0, vUv); k += sv * (uFlick[0] * (sv.r > 0.012 ? shadowLight(0, Ps, rnd, 0.035, 0.05) : 1.0) - 1.0);
    sv = share(1, vUv); k += sv * (uFlick[1] * (sv.r > 0.012 ? shadowLight(1, Ps, rnd, 0.035, 0.05) : 1.0) - 1.0);
    sv = share(2, vUv); k += sv * (uFlick[2] * (sv.r > 0.012 ? shadowLight(2, Ps, rnd, 0.035, 0.05) : 1.0) - 1.0);
    sv = share(3, vUv); k += sv * (uFlick[3] * (sv.r > 0.012 ? shadowLight(3, Ps, rnd, 0.035, 0.05) : 1.0) - 1.0);
    sv = share(4, vUv); k += sv * (uFlick[4] * (sv.r > 0.012 ? 0.5 * (shadowLight(4, Ps, rnd, 0.035, 0.05) + shadowLight(5, Ps, rnd, 0.035, 0.05)) : 1.0) - 1.0);
    sv = share(5, vUv); k += sv * ((sv.g > 0.012 ? shadowLight(6, Ps, rnd, 0.04, 0.05) : 1.0) - 1.0);
    col *= max(k, 0.0);
    // 발밑 접지 그림자: 발이 닿은 자리마다 짙게, 몸 아래는 옅게(발이 뜨면 옅어진다)
    float ao = 0.0;
    for (int i = 0; i < ${AO_SLOTS}; i++) { if (uAO[i].w <= 0.0) continue; vec3 dd = P - uAO[i].xyz; ao += uAO[i].w * exp(-dot(dd.xy, dd.xy) / (uAOr[i] * uAOr[i])) * (1.0 - smoothstep(0.02, 0.30, abs(dd.z))); }
    col *= 1.0 - min(ao, 0.72);
    // 바닥을 쓸고 가는 눈가루(바람 방향으로 흐르는 띠)
    vec2 wd = uWindDir; float al = dot(P.xy, wd), ac = dot(P.xy, vec2(-wd.y, wd.x));
    float n = fbm(vec2(al*0.50 - uWindPhase*0.50, ac*2.4 + P.z*0.7));
    float deck = smoothstep(-0.5, -0.1, P.z) * (1.0 - smoothstep(1.7, 2.4, P.z));
    float m = smoothstep(0.50, 0.82, n) * deck * (0.30 + 0.70*uGust);
    col += (vec3(0.30, 0.36, 0.46) * 0.55 + col * 0.8) * m * 0.42;
  }
  // 협곡 안개가 천천히 흐른다. 먼 조각(깊이 그림 없음)은 깊이를 그림 색으로 어림한다(T14): 청록(심연 안개)이거나 어두운(절벽 그늘) 곳일수록 far_z,
  // 밝은 눈·갈색 흙(다리 끝 땅)은 바닥 높이(0). 예전에는 먼 조각 전체를 가장 먼 깊이로 쳐서 다리 끝 땅까지 안개가 덮였다
  float abyss = max(smoothstep(uFarTeal.x, uFarTeal.y, 0.5 * (col.g + col.b) - col.r), 1.0 - smoothstep(uFarDark.x, uFarDark.y, dot(col, vec3(0.2126, 0.7152, 0.0722))));
  float pz = uNear > 0.5 ? P.z : mix(0.0, uFarZ, abyss);
  float mz = smoothstep(uFogZ.x, uFogZ.y, pz);
  float fn = fbm(P.xy*0.065 + vec2(uTime*0.07, -uTime*0.045) + pz*0.11);
  col = mix(col, uFogCol, mz * smoothstep(0.30, 0.75, fn) * uFogMix);
  // 깊을수록 어둡게(T14): 다리 상판(z 0 언저리)은 dark_z 위라 그대로다. 깊은 곳은 어둡고 중간 밝기는 dark_min 배로 누르되
  // 밝은 얼음·폭포(keep_hi 위)는 덜 누르고, 어두운 화소(crush.ref 아래)는 더 눌러 검은 절벽과 밝은 얼음의 대비를 살린다(승인 시안의 심연)
  // 가까운 조각도 다리 아래(near_gate 아래)의 심연 빛깔(청록·어둠) 화소는 먼 조각과 같은 규칙으로 누른다 — 가까운·먼 조각 경계에서 깊이 차로 생기던 네모 띠를 없앤다
  { float dk = smoothstep(uDarkZ.x, uDarkZ.y, pz), lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (uNear > 0.5) dk = max(dk, abyss * smoothstep(uNearGate.x, uNearGate.y, P.z));
    float g = mix(uDarkMin, 1.0, smoothstep(uKeepHi.x, uKeepHi.y, lum)) * pow(clamp(lum / uCrush.x, 1e-4, 1.0), uCrush.y);
    col *= mix(1.0, g, dk); }
  // 가짜 시차 안개 층(T14): 층 k 의 무늬는 화면 좌표 (u, v) 에서 카메라 이동의 (1 - k) 만큼 뺀 자리를 읽는다 — 화면에서 카메라의 k 배로 흐른다.
  // 다리 아래(par_z 아래)에만 깐다. 직교 카메라라 진짜 시차는 없어서 층마다 다른 이동 배율로 깊이를 흉내 낸다
  { vec2 s = vec2(uCell.x + vUv.x * uCell.z, uCell.y + vUv.y * uCell.z); float below = smoothstep(uParZ.x, uParZ.y, pz);
    for (int i = 0; i < ${PAR}; i++) {
      if (i >= uParN) break; // 품질 단계의 층 수(T16): low 는 앞 층 하나만 fbm 을 돈다
      vec2 q = (s - (1.0 - uPar[i].x) * uCamUV) * uPar[i].y + uParDrift[i] * uTime;
      float n = fbm(q + uPar[i].w); // w = 층마다 무늬를 어긋내는 offset(config)
      col = mix(col, uParCol[i], below * smoothstep(uParEdge.x, uParEdge.y, n) * uPar[i].z);
    } }
  gl_FragColor = vec4(col, 1.0);
  gl_FragDepth = clamp(d01 + uBias / (uEnc.y - uEnc.x), 0.0, 1.0);
}`;

// 조각이 함께 쓰는 값. lp = 활성 광원 6개(Vector3, 화로 넷·횃불 둘), rig = ShadowRig. 심연·시차 값은 config view.look(abyss, parallax)
export function cellUniforms(st, mapCam, lp, moonTo, rig) {
  const ab = LOOK.abyss, pa = LOOK.parallax, V2 = (a) => new THREE.Vector2(a[0], a[1]);
  return Object.assign({
    uFogCol: { value: new THREE.Vector3(...ab.fog_col) }, uFogMix: { value: ab.fog_mix }, uFogZ: { value: V2(ab.fog_z) }, uDarkZ: { value: V2(ab.dark_z) }, uDarkMin: { value: ab.dark_min }, uFarZ: { value: ab.far_z }, uCrush: { value: new THREE.Vector2(ab.crush.ref, ab.crush.gamma) }, uMipBias: { value: LOOK.mip_bias ?? 0 }, uKeepHi: { value: V2(ab.keep_hi) }, uFarTeal: { value: V2(ab.far_teal) }, uFarDark: { value: V2(ab.far_dark) }, uNearGate: { value: V2(ab.near_gate) },
    uParZ: { value: V2(pa.z) }, uParEdge: { value: V2(pa.edge) }, uCamUV: { value: st.camUV }, uParN: { value: pa.layers.length },
    uPar: { value: pa.layers.map((l) => new THREE.Vector4(l.k, l.scale, l.alpha, l.offset)) }, uParCol: { value: pa.layers.map((l) => new THREE.Vector3(...l.col)) }, uParDrift: { value: pa.layers.map((l) => V2(l.drift)) },
    uRight: { value: st.RIGHT }, uUp: { value: st.UP }, uFwd: { value: st.FWD }, uRefW: { value: st.refW }, uEnc: { value: new THREE.Vector2(mapCam.near, mapCam.far) },
    uBias: { value: 0.07 }, uTime: { value: 0 }, uGust: { value: 0 }, uFlick: { value: [1, 1, 1, 1, 1, 1] }, uLp: { value: lp }, uMoonTo: { value: moonTo },
    uAO: { value: Array.from({ length: AO_SLOTS }, () => new THREE.Vector4()) }, uAOr: { value: new Array(AO_SLOTS).fill(0.2) },
    uWindDir: { value: new THREE.Vector2(1, 0) }, uWindPhase: { value: 0 },
  }, rig.uniforms);
}

// 품질 단계(T16): 시차 안개 층을 앞에서부터 parallax_layers 개만 그린다. 셰이더는 다시 만들지 않는다(유니폼 하나).
export function setCellQuality(U, tier) {
  U.uParN.value = Math.max(0, Math.min(LOOK.parallax.layers.length, tier.parallax_layers));
}

// files[id] = { color, depth, light } (three 그림, 먼 조각은 depth·light 가 null). 사각형 도형은 한 개를 나눠 쓴다.
export function createCells(st, map, files, shared) {
  const geometry = new THREE.PlaneGeometry(1, 1), group = new THREE.Group(), meshes = [], frag = FRAG(LOOK.parallax.layers.length);
  const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  for (const c of map.cells) {
    const f = files[c.id], near = !!(c.depth && c.light);
    const mat = new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, vertexShader: vert, fragmentShader: frag,
      uniforms: Object.assign({}, shared, {
        uColor: { value: f.color }, uDepth: { value: near ? f.depth : f.color }, uLight: { value: near ? f.light : f.color }, uNear: { value: near ? 1 : 0 },
        uCell: { value: new THREE.Vector3(c.u0, c.v0, c.size_m) }, uPx: { value: new THREE.Vector3(c.color_px, c.light_px || 1, c.depth_px || 1) },
      }) });
    const m = new THREE.Mesh(geometry, mat);
    m.quaternion.copy(st.camera.quaternion);
    // 사각형은 fwd 에 직각인 평면 위 (u0, v0)~(u0 + size, v0 + size). 카메라 앞 150 m(near~far 안)에 둔다 — 깊이는 셰이더가 쓴다(시험 main.js:134)
    m.position.set(0, 0, 0).addScaledVector(st.RIGHT, c.u0 + c.size_m / 2).addScaledVector(st.UP, c.v0 + c.size_m / 2).addScaledVector(st.FWD, st.refW + 150);
    m.scale.set(c.size_m, c.size_m, 1); m.renderOrder = -10; m.userData.near = near;
    group.add(m); meshes.push(m);
  }
  return { group, meshes, geometry, near: meshes.filter((m) => m.userData.near).length, far: meshes.filter((m) => !m.userData.near).length };
}
