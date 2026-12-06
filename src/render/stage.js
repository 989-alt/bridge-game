// 렌더러, 직교 카메라, 후처리(빛 번짐, 가장자리 어둡게, 필름 입자). 시험 장면 main.js:44~45, :68~72, :246~256 을 옮겼다. TDD 1절, 1.1절.
// 안쪽 해상도는 config.view 이고 화소 비율은 1 이다. setSize(w, h, false) 라 CSS 는 건드리지 않는다(stage.css 가 늘린다).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// mapCam = manifest.camera, view = config.view
export function createStage(canvas, mapCam, view) {
  const W = view.width_px, H = view.height_px;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false; // 후처리가 여러 번 그리므로 한 프레임의 합을 직접 센다(world.render 에서 reset)

  const RIGHT = V3(mapCam.right), UP = V3(mapCam.up), FWD = V3(mapCam.fwd), REF = V3(mapCam.ref);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, mapCam.near, mapCam.far);
  camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(RIGHT, UP, FWD.clone().negate()));
  const scene = new THREE.Scene();
  scene.add(camera); // 눈안개처럼 카메라에 붙는 물체가 있다

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.50, 0.75, 0.80));
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 q = (vUv - 0.5) * vec2(1.0, 0.80); c.rgb *= mix(1.0, 0.72, smoothstep(0.30, 0.78, length(q)));
  c.rgb += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * 0.010; gl_FragColor = c; }` });
  composer.addPass(grade); composer.addPass(new OutputPass());

  const st = { renderer, scene, camera, composer, grade, RIGHT, UP, FWD, refW: REF.dot(FWD), W, H, baseViewM: view.base_view_m, pxPerM: 0, vw: 0, vh: 0, cu: 0, cv: 0 };
  return st;
}

// 카메라를 바닥의 초점(세계 X, Y)과 게임 배율에 맞춘다. 1배는 화면 가로 base_view_m 다(TDD 1.1절).
// 카메라는 right·up 으로만 움직이고 fwd 자리는 ref·fwd 에 둔다 — 그래야 배경 깊이 값과 같은 잣대다.
// 자리는 배경 그림의 화소(px_per_m)에 맞춘다(시험 main.js:315).
export function placeCamera(st, X, Y, zoom, imgPxPerM) {
  const { camera, RIGHT, UP, FWD } = st;
  st.vw = st.baseViewM / zoom; st.vh = (st.vw * st.H) / st.W; st.pxPerM = st.W / st.vw;
  camera.left = -st.vw / 2; camera.right = st.vw / 2; camera.top = st.vh / 2; camera.bottom = -st.vh / 2; camera.updateProjectionMatrix();
  st.cu = Math.round((RIGHT.x * X + RIGHT.y * Y) * imgPxPerM) / imgPxPerM;
  st.cv = Math.round((UP.x * X + UP.y * Y) * imgPxPerM) / imgPxPerM;
  camera.position.set(0, 0, 0).addScaledVector(RIGHT, st.cu).addScaledVector(UP, st.cv).addScaledVector(FWD, st.refW);
  camera.updateMatrixWorld(true);
}
