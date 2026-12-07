// 렌더러, 직교 카메라, 후처리(빛 번짐, 가장자리 어둡게, 필름 입자). 시험 장면 main.js:44~45, :68~72, :246~256 을 옮겼다. TDD 1절, 1.1절.
// 안쪽 해상도는 config.view × 품질 단계의 scale 이고 화소 비율은 1 이다. setSize(w, h, false) 라 CSS 는 건드리지 않는다(stage.css 가 화면 크기로 늘린다).
// 품질 단계(T16, config.quality.tiers): scale(안쪽 해상도 배율)·msaa(장면 렌더 타깃 표본 수)는 여기서, 나머지는 각 모듈이 setQuality 로 받는다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setFlicker } from '../logic/wind.js';

export const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// 보기 값(config.view.look): 비네트·밉맵·인물 테두리빛·눈·깜빡임·심연·가짜 시차. createStage 가 채우고, 그 뒤에 만드는 조각·눈·인물이 읽는다(T14).
// world.js 가 이 모듈들에 config 를 넘기지 않으므로 createStage 가 받은 config.view 에서 한 번 꺼내 나눈다.
export const LOOK = {};

// mapCam = manifest.camera, view = config.view, tier = config.quality.tiers 의 한 단계
export function createStage(canvas, mapCam, view, tier) {
  const W = view.width_px, H = view.height_px;
  Object.assign(LOOK, view.look); setFlicker(LOOK.flicker);
  const vg = LOOK.vignette;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false; // 후처리가 여러 번 그리므로 한 프레임의 합을 직접 센다(world.render 에서 reset)

  const RIGHT = V3(mapCam.right), UP = V3(mapCam.up), FWD = V3(mapCam.fwd), REF = V3(mapCam.ref);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, mapCam.near, mapCam.far);
  camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(RIGHT, UP, FWD.clone().negate()));
  const scene = new THREE.Scene();
  scene.add(camera); // 눈안개처럼 카메라에 붙는 물체가 있다

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: tier.msaa }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.50, 0.75, 0.80));
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uVig: { value: new THREE.Vector3(vg.inner, vg.outer, vg.min) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform vec3 uVig; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 q = (vUv - 0.5) * vec2(1.0, 0.80); c.rgb *= mix(1.0, uVig.z, smoothstep(uVig.x, uVig.y, length(q)));
  c.rgb += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * 0.010; gl_FragColor = c; }` });
  composer.addPass(grade); composer.addPass(new OutputPass());

  // camUV: 카메라 자리 (cu, cv). 조각 셰이더의 가짜 시차 층이 같은 객체를 유니폼으로 읽는다
  // baseW·baseH = config.view(화면 비율과 UI 좌표의 잣대), W·H = 실제 안쪽 해상도(점 크기 pxPerM 의 잣대)
  const st = { renderer, scene, camera, composer, grade, RIGHT, UP, FWD, refW: REF.dot(FWD), baseW: W, baseH: H, W, H, scale: 1, baseViewM: view.base_view_m, pxPerM: 0, vw: 0, vh: 0, cu: 0, cv: 0, camUV: new THREE.Vector2() };
  setRenderScale(st, tier);
  return st;
}

// 품질 단계의 안쪽 해상도와 MSAA 를 건다(처음과 자동 전환 때). 화면에 보이는 크기는 CSS 가 정하므로 그대로다.
// 표본 수가 바뀌면 렌더 타깃을 버려 다음 그리기에서 새 표본 수로 다시 만들게 한다.
export function setRenderScale(st, tier) {
  const w = Math.max(1, Math.round(st.baseW * tier.scale)), h = Math.max(1, Math.round(st.baseH * tier.scale));
  Object.assign(st, { W: w, H: h, scale: tier.scale });
  st.renderer.setSize(w, h, false);
  for (const rt of [st.composer.renderTarget1, st.composer.renderTarget2]) if (rt.samples !== tier.msaa) { rt.samples = tier.msaa; rt.dispose(); }
  st.composer.setSize(w, h);
  st.grade.uniforms.uRes.value.set(w, h);
}

// 카메라를 바닥의 초점(세계 X, Y)과 게임 배율에 맞춘다. 1배는 화면 가로 base_view_m 다(TDD 1.1절).
// 카메라는 right·up 으로만 움직이고 fwd 자리는 ref·fwd 에 둔다 — 그래야 배경 깊이 값과 같은 잣대다.
// 자리는 반올림하지 않는다(T14): 배경 그림 화소(px_per_m)에 맞추면 배경만 프레임마다 1·2 화소씩 번갈아 움직여 인물·눈과 어긋나게 떨렸다
// (diag-canyon-motion-1 B). 조각 그림은 LinearFilter(밉맵)라 실수 자리에서도 번지거나 이음매가 생기지 않는다. 다섯째 인자는 부르는 쪽(world.js) 호환으로 받기만 한다.
export function placeCamera(st, X, Y, zoom) {
  const { camera, RIGHT, UP, FWD } = st;
  st.vw = st.baseViewM / zoom; st.vh = (st.vw * st.baseH) / st.baseW; st.pxPerM = st.W / st.vw;
  camera.left = -st.vw / 2; camera.right = st.vw / 2; camera.top = st.vh / 2; camera.bottom = -st.vh / 2; camera.updateProjectionMatrix();
  st.cu = RIGHT.x * X + RIGHT.y * Y;
  st.cv = UP.x * X + UP.y * Y;
  st.camUV.set(st.cu, st.cv);
  camera.position.set(0, 0, 0).addScaledVector(RIGHT, st.cu).addScaledVector(UP, st.cv).addScaledVector(FWD, st.refW);
  camera.updateMatrixWorld(true);
}
