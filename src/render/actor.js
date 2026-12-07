// 인물 하나. char.json(TDD 4.6절)대로 뼈대 GLB, 방향 8장의 겉모습, 동작 섞기, 옷자락(garment·cloth)을 만든다. 같은 모델은 SkeletonUtils 로 복제한다.
// 시험 장면 main.js:136~150(인물 만들기·재질 값), :297·:304(방향별 겉모습), :306~309(서기·걷기·뛰기 섞기)를 옮겼다. TDD 1.3절, 3절 표.
// 몸(Body)은 GLB 에 재질이 없고 겉모습 그림을 입는다. 부품 노드(guard 의 spear)는 GLB 의 자체 그림을 쓰되 몸과 같은 인물 재질(같은 빛 계산)로 바꾼다.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { charMaterial } from './lighting.js';
import { Cloth } from './cloth.js';
import { Garment } from './garment.js';
import { LOOK } from './stage.js';

// 재질 기본값(시험 main.js:138 몸, :141 천). char.json 의 material 이 모델마다 덮어쓴다(TDD 3절 표, 4.6절)
const BODY = { gain: 2.7, gamma: 1.32, sat: 1.3, sheen: 1.3, snow: 0.06, hero: 0.8, rimc: 0.9, despeck: 1.0, cavity: 0.5 };
const CLOTH = { twoSided: true, gain: 1.75, gamma: 1.25, sat: 1.25, sheen: 1.3, trans: 0.30, snow: 0.06 * 0.7, hero: 0.8, rimc: 0.9 };
// 인물이 배경보다 먼저 읽히게(T14): config view.look.actor 의 hero(주인공 빛, 옷 색을 띤 밝기 띄움)·rimc(찬 테두리빛)로 재질 기본값을 덮고,
// expo(인물 노출)를 인물 재질에만 준다 — 배경과 같은 밝기로 맞추는 것이 아니라 인물만 띄운다. 재질 끝의 밝기 누르기는 색 비율을 지키므로 옷 색이 바래지 않는다.
// 몸·천·부품이 같은 값을 쓴다. 빛 유니폼(lightU)은 나눠 쓰되 uExpo 만 인물 몫으로 바꾼 사본을 쓴다(world.js 의 공용 값은 건드리지 않는다)
const lift = () => { const { hero, rimc } = LOOK.actor ?? {}; return { ...(hero !== undefined && { hero }), ...(rimc !== undefined && { rimc }) }; };
const liftU = (lightU) => (LOOK.actor?.expo !== undefined ? Object.assign({}, lightU, { uExpo: { value: LOOK.actor.expo } }) : lightU);
export const MOVE_CLIPS = ['Idle', 'Walk', 'Run']; // 전령의 서기·걷기·뛰기(TDD 1.3절)
const STAND = { idle: 1, walk: 0, run: 0, phase: 0 };

// 모델 하나를 읽는다. dir 은 'assets/chars/<id>/'. 동작 트랙은 0 초에서 시작하게 자른다(시험 main.js:147).
export async function loadModel(loader, dir) {
  const char = await loader.json(dir + 'char.json');
  const [gltf, skins, cloth] = await Promise.all([
    loader.glb(dir + char.glb),
    Promise.all(char.skins.map((f) => loader.texture(dir + f).then((t) => {
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; // 시험 main.js:53~58
      return t;
    }))),
    Promise.all((char.cloth ?? []).map(async (c) => {
      const [data, map] = await Promise.all([loader.json(dir + c.data), loader.texture(dir + c.map)]);
      map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4; // 시험 main.js:66
      return { data, map, uvScale: c.uv_scale ?? 1 };
    })),
  ]);
  const clips = {};
  for (const c of gltf.animations) {
    for (const tr of c.tracks) { const t0 = tr.times[0]; for (let i = 0; i < tr.times.length; i++) tr.times[i] -= t0; }
    c.resetDuration(); clips[c.name] = c;
  }
  return { char, scene: gltf.scene, clips, skins, cloth, partMaps: [], ready: false };
}

// 몸의 도형은 인물마다 따로 둔다(garment 가 aOff 를 인물마다 붙인다). 속성 자체는 나눠 써서 GPU 에는 한 번만 오른다.
function ownGeometry(src) {
  const g = new THREE.BufferGeometry();
  g.setIndex(src.index);
  for (const [k, v] of Object.entries(src.attributes)) g.setAttribute(k, v);
  return g;
}

// 인물 하나를 세운다. lightU = ctx.three.lightU. 장면에 넣는 것은 부르는 쪽이 한다(group, cloths[].mesh).
export function createActor(model, lightU0) {
  const mat0 = model.char.material ?? {}, lightU = liftU(lightU0);
  if (!model.ready) { // 부품 재질은 원본에서 한 번 바꾼다. 복제는 재질을 나눠 쓴다
    model.scene.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || !o.material) return;
      const m = o.material;
      o.material = charMaterial(lightU, { ...BODY, ...lift(), ...mat0, map: m.map, twoSided: m.side === THREE.DoubleSide });
      if (m.map) model.partMaps.push(m.map);
    });
    model.ready = true;
  }
  const root = SkeletonUtils.clone(model.scene), holder = new THREE.Group(), group = new THREE.Group();
  holder.rotation.x = Math.PI / 2; holder.add(root); group.add(holder); // glTF 는 Y 가 위, 세계는 Z 가 위(시험 main.js:137)
  let skinned = null;
  root.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.layers.enable(1); if (o.isSkinnedMesh) skinned = o; });
  skinned.geometry = ownGeometry(skinned.geometry);
  const mat = skinned.material = charMaterial(lightU, { ...BODY, ...lift(), ...mat0, map: model.skins[0] });
  const garment = model.char.garment ? new Garment(skinned, { wind: model.char.garment.wind }) : null;
  const cloths = model.cloth.map((c) => {
    const cl = new Cloth(c.data, skinned, c.map, model.char.caps ?? []);
    cl.mesh.material = charMaterial(lightU, { ...CLOTH, ...lift(), map: c.map, uvScale: c.uvScale });
    cl.mesh.layers.enable(1);
    return cl;
  });
  const parts = Object.fromEntries(Object.entries(model.char.parts ?? {}).map(([k, names]) => [k, names.map((n) => root.getObjectByName(n)).filter(Boolean)]));
  const feet = (model.char.feet ?? []).map((n) => skinned.skeleton.getBoneByName(n)).filter(Boolean);
  return { model, group, root, skinned, mat, garment, cloths, parts, feet, mixer: new THREE.AnimationMixer(root), acts: {}, skin: -1 };
}

// 자리(세계 X, Y)와 방향(라디안, 0 이 +X). 몸은 방향 + 90도로 돈다(시험 main.js:297~298, :304).
export function placeActor(a, X, Y, ang) {
  a.group.position.set(X, Y, 0);
  a.group.rotation.z = ang + Math.PI / 2;
}

// 겉모습 번호(0~7)의 그림을 입힌다(시험 main.js:304)
export function setSkin(a, k) {
  if (a.skin === k) return;
  a.mat.uniforms.map.value = a.model.skins[k];
  a.skin = k;
}

// names 에 든 부품만 숨긴다(char.json parts 의 이름)
export function hideParts(a, names) {
  for (const [k, nodes] of Object.entries(a.parts)) for (const o of nodes) o.visible = !names.includes(k);
}

// 동작 하나를 phase(0~1)만큼 민 자리에서 돌린다(NPC)
export function playClip(a, name, phase) {
  const clip = a.model.clips[name], loop = a.model.char.clips?.[name]?.loop !== false;
  a.mixer.stopAllAction(); a.acts = {};
  const act = a.acts[name] = a.mixer.clipAction(clip);
  act.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity).play();
  act.clampWhenFinished = !loop;
  act.time = phase * clip.duration;
  a.mixer.update(0);
}

// 전령: 서기·걷기·뛰기를 함께 돌리고 무게로 섞는다. 걷기와 뛰기는 한 위상으로 묶는다(시험 main.js:148, :305~309)
export function startMove(a) {
  a.mixer.stopAllAction(); a.acts = {};
  for (const n of MOVE_CLIPS) a.acts[n] = a.mixer.clipAction(a.model.clips[n]).reset().play();
  a.acts.Walk.timeScale = a.acts.Run.timeScale = 0;
  setMoveBlend(a, STAND);
  a.mixer.update(0);
}

// b = { idle, walk, run, phase }(ctx.game.player.blend). 객체가 아니면 서기다.
// shortcut: blend 의 꼴은 T05(logic/move.js)가 정한다. 지금은 data.js 가 0 을 깔아 서기뿐이다 — T05 가 꼴을 바꾸면 여기를 맞춘다.
export function setMoveBlend(a, b) {
  const v = b && typeof b === 'object' ? b : STAND, { Idle, Walk, Run } = a.acts;
  Idle.weight = v.idle; Walk.weight = v.walk; Run.weight = v.run;
  Walk.time = v.phase * Walk.getClip().duration; Run.time = v.phase * Run.getClip().duration;
}

// 뼈대의 동작 가중치 가운데 가장 큰 동작의 이름(소문자). 값은 믹서가 실제로 쓴 무게에서 읽는다.
export function topClip(a) {
  let best = null, bw = -Infinity;
  for (const [n, act] of Object.entries(a.acts)) { const w = act.getEffectiveWeight(); if (w > bw) { bw = w; best = n; } }
  return best && best.toLowerCase();
}

// 한 스텝: 동작을 돌리고 뼈 자리를 고친 뒤 옷자락을 푼다(시험 main.js:309~310). wind = THREE.Vector3(m/s), t = 쌓은 시간.
// 옷자락에 든 시간(ms)을 돌려준다. cloth 가 거짓이면 동작과 뼈대만 돌리고 옷자락은 이번 스텝에 풀지 않는다(화면 밖, T11).
export function stepActor(a, dt, wind, t, cloth = true) {
  a.mixer.update(dt);
  a.group.updateMatrixWorld(true);
  a.skinned.skeleton.update();
  if (!cloth) return 0;
  const c0 = performance.now();
  if (a.garment) a.garment.step(dt, wind, t);
  for (const c of a.cloths) c.step(dt, wind, t);
  return performance.now() - c0;
}

// 다시 하기: 옷자락을 다음 스텝에 뼈 자리에서 새로 시작하게 한다
export function restartCloth(a) {
  if (a.garment) a.garment.started = false;
  for (const c of a.cloths) c.started = false;
}
