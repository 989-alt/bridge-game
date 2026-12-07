// 컷 화면. 컷 그림 두 장(앞 컷·지금 컷)을 전체 화면 사각형 하나에 겹쳐 그리고, 천천히 키우고, 눈발 한 겹(FX4, 셰이더)을 얹는다. GDD 6.4절, TDD 2.2절.
// 눈발은 그림 영역 안의 정한 높이 구간(SNOW_BAND)에만 내린다 — 글자 뒤에서 움직이지 않게(T15).
// 그림은 비율을 지켜 화면 안에 넣고 남는 곳은 검게 둔다. 그림은 sRGB 값 그대로 읽어 그대로 쓴다(후처리를 거치지 않는다).
// warm 에서 그림 6장과 사각형을 GPU 에 올려 두어, 대화를 처음 열 때 renderer.info.memory 가 늘지 않는다.
import * as THREE from 'three';
import { prepTexture } from './cells.js';

// 끝 화면에서 닫는 컷을 어둡게 하는 밝기 배율 [안] — GDD 8절 "어둡게 한 닫는 컷"
const END_DIM = 0.35;
// 눈발 색: tokens.json palette grade.play.snow(#C9D3D8)를 0~1 로 옮겼다
const SNOW_RGB = [0.788, 0.827, 0.847];
// 눈발이 내리는 화면 높이 구간(아래 0 ~ 위 1)(T15). 그림 영역에만 내리고 글자 위를 덮지 않는다.
//   대화: 위 띠(tokens canvas.cut_bars.top 0.03) 아래부터, 아래의 이름·대사 묶음(화면 아래 약 0.26, dialogue.css #dlg) 위까지
//   끝 화면: 아래 띠(약 0.11, 그 안에 "처음부터 다시") 위부터, 위쪽 끝 글 묶음(dialogue.css #dlg-end .head, 화면 위 약 0.3) 아래까지
const SNOW_BAND = { cut: [0.3, 0.965], end: [0.12, 0.66] };
const SNOW_FEATHER = 0.04;

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
uniform sampler2D tA, tB; uniform float uMix, uGrowA, uGrowB, uDim, uTime, uAspect, uFeather; uniform vec2 uFit, uBand; uniform vec3 uSnow; varying vec2 vUv;
vec3 cut(sampler2D t, vec2 uv, float g){
  vec2 p = (uv - 0.5) / uFit / (1.0 + g) + 0.5;
  return (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? vec3(0.0) : texture2D(t, p).rgb;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 화면 공간의 눈 한 겹: 칸마다 한 송이, 칸 크기·떨어지는 빠르기·흔들림이 겹마다 다르다
float flakes(vec2 q, float cells, float fall, float r){
  q *= cells; q.y += uTime * fall; q.x += sin(q.y * 0.35 + uTime * 0.7) * 0.6 + uTime * fall * 0.35;
  vec2 id = floor(q), f = fract(q) - 0.5; float h = hash(id);
  vec2 o = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.7;
  return step(0.55, h) * (1.0 - smoothstep(r * 0.4, r, length(f - o))) * (0.5 + 0.5 * h);
}
void main(){
  vec3 c = mix(cut(tA, vUv, uGrowA), cut(tB, vUv, uGrowB), uMix) * uDim;
  vec2 q = vec2(vUv.x * uAspect, vUv.y);
  float s = flakes(q, 9.0, 1.6, 0.16) * 0.55 + flakes(q + 13.0, 16.0, 2.6, 0.13) * 0.35 + flakes(q + 29.0, 5.0, 1.1, 0.06) * 0.45;
  s *= smoothstep(uBand.x, uBand.x + uFeather, vUv.y) * (1.0 - smoothstep(uBand.y - uFeather, uBand.y, vUv.y));
  gl_FragColor = vec4(c + uSnow * s * 0.6, 1.0);
}`;

// textures: { 컷 id: THREE.Texture }. 컷 그림은 전부 같은 크기다(tokens.json canvas.asset_px.cut) — 맞춤 비율은 첫 장으로 센다.
export function createCutscene(renderer, textures) {
  for (const t of Object.values(textures)) prepTexture(t, false);
  const first = Object.values(textures)[0], W = renderer.domElement.width, H = renderer.domElement.height;
  const ia = first.image.width / first.image.height, ca = W / H;
  const u = {
    tA: { value: first }, tB: { value: first }, uMix: { value: 1 }, uGrowA: { value: 0 }, uGrowB: { value: 0 }, uDim: { value: 1 }, uTime: { value: 0 },
    uAspect: { value: ca }, uFit: { value: new THREE.Vector2(Math.min(1, ia / ca), Math.min(1, ca / ia)) }, uSnow: { value: new THREE.Vector3(...SNOW_RGB) },
    uBand: { value: new THREE.Vector2(...SNOW_BAND.cut) }, uFeather: { value: SNOW_FEATHER },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh), cam = new THREE.Camera();
  const cs = {
    top: null, // 마지막으로 그린 것 가운데 더 진한 컷 id
    warm() {
      for (const t of Object.values(textures)) renderer.initTexture(t);
      renderer.render(scene, cam); // 사각형과 셰이더를 한 번 그려 올린다. 첫 프레임의 장면이 덮어 그린다
    },
    // v = cutView 의 값에 dim(끝 화면) 을 더한 것. t = 눈발 시계(초)
    render(v, t) {
      const b = textures[v.b], a = v.a ? textures[v.a] : b;
      u.tA.value = a; u.tB.value = b;
      u.uMix.value = v.mix; u.uGrowA.value = v.growA; u.uGrowB.value = v.growB; u.uDim.value = v.dim ? END_DIM : 1; u.uTime.value = t; u.uBand.value.set(...(v.dim ? SNOW_BAND.end : SNOW_BAND.cut));
      cs.top = v.top;
      renderer.info.reset(); // 장면이 그려지지 않는 동안 한 프레임의 값을 여기서 센다(world.render 와 같은 방식)
      renderer.setRenderTarget(null);
      renderer.render(scene, cam);
    },
  };
  return cs;
}
