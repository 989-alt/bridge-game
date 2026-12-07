// 인물 시스템. 배치대로 15명(전령과 NPC 14명)을 세우고, 화면 밖이어도 매 스텝 동작과 뼈대를 돌린다. TDD 2.2절, 2.3절, 3절 표, 7절.
// 옷자락은 여유 사각형(화면 + CLOTH_MARGIN_M) 안 인물만 매 스텝 풀고, 밖 인물은 한 스텝에 한 명씩 돌아가며 그 스텝의 dt 로 푼다(T11).
// 전령은 ctx.game.player 의 자리·방향·blend 를, NPC 는 ctx.game.npcs 의 자리·방향·동작·위상·숨긴 부품을 입힌다.
// 그림자 드리우는 몸과 발밑 그늘을 ctx.three.casters·feet 에 올린다(배열은 갈아 끼우지 않고 안의 값을 고친다).
// 노드 npc·anim·wind·player(anim) 와 성능 값 cloth_ms·cloth_solved 를 낸다. 값은 실제 뼈대(boneMatrices)와 실제 옷자락 정점에서 읽는다.
import * as THREE from 'three';
import { loadModel, createActor, placeActor, setSkin, hideParts, playClip, startMove, setMoveBlend, topClip, stepActor, restartCloth } from '../render/actor.js';
import { createWatch, watchPush, watchCount } from '../logic/anim-watch.js';
import { gddToWorld, facingToSkin } from '../logic/coords.js';
import { screenBox, inBox, assignShade, pickSolve, CLOTH_MARGIN_M, AO_SLOTS } from '../logic/cull.js';

const CHARS = 'assets/chars/';
const BODY_Z = 0.9, CASTER_R = 1.35;                       // 그림자 드리우는 몸의 가운데 높이와 반지름(시험 main.js:284, :322)
const FOOT = { w: 0.62, r: 0.17, z0: 0.10, dz: 0.16 };     // 발밑 그늘: 발이 뜨면 옅어진다(시험 main.js:324)
const UNDER = { w: 0.36, r: 0.62 };                        // 몸 아래 옅은 그늘(시험 main.js:325)
const PICK = 16;                                           // 옷자락 표본으로 읽는 정점 수(인물마다, 옷자락마다)
const ENTER_STEPS = 60;                                    // 화면에 들어온 뒤 옷이 튀는지 보는 스텝 수(wind.enterJump)

let S = null;

export default {
  name: 'actors',
  async load(ctx, loader) {
    const pl = ctx.data.placement, ids = [...new Set([pl.player.model, ...pl.npcs.map((n) => n.model)])];
    const models = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await loadModel(loader, `${CHARS}${id}/`)])));
    S = { models };
  },
  init(ctx) {
    const { scene, lightU } = ctx.three, pl = ctx.data.placement;
    const player = createActor(S.models[pl.player.model], lightU);
    const npcs = pl.npcs.map((n) => createActor(S.models[n.model], lightU));
    const all = [player, ...npcs];
    for (const a of all) {
      scene.add(a.group);
      for (const c of a.cloths) scene.add(c.mesh);
      a.pick = samplePicks(a);
      a.sample = new Float32Array(a.pick.size);
      a.caster = { c: new THREE.Vector3(), r: CASTER_R };
      // 발밑 그늘: 0번이 몸 아래(늘 무게가 있다), 그 뒤가 발. 자리가 모자라면 앞 번호부터 받는다(logic/cull.js assignShade)
      a.shade = [{ p: new THREE.Vector3(), w: UNDER.w, r: UNDER.r, who: 0 }, ...a.feet.map(() => ({ p: new THREE.Vector3(), w: 0, r: FOOT.r, who: 0 }))];
      a.prev = new Float32Array(a.sample.length);
      a.dist = 0;
    }
    all.forEach((a, who) => { for (const e of a.shade) e.who = who; });
    Object.assign(S, { player, npcs, all, order: all.slice(), wind: new THREE.Vector3(), tmp: new THREE.Vector3(), clothMs: 0, clothSolved: 0 });
  },
  warm(ctx) {
    const { renderer, scene, camera } = ctx.three;
    for (const m of Object.values(S.models)) for (const t of [...m.skins, ...m.cloth.map((c) => c.map), ...m.partMaps]) renderer.initTexture(t);
    renderer.compile(scene, camera);
  },
  reset(ctx) {
    const g = ctx.game;
    startMove(S.player);
    S.npcs.forEach((a, i) => { const n = g.npcs[i]; playClip(a, n.clip, n.phase); hideParts(a, n.hideParts); });
    for (const a of S.all) restartCloth(a);
    S.watch = createWatch(S.all.map((a) => ({ pose: a.skinned.skeleton.boneMatrices.length, cloth: a.sample.length })), ctx.cfg.watch);
    ctx.three.casters.length = 0; ctx.three.feet.length = 0;
    // 옷자락 건너뛰기의 기록(노드 wind). 쌓인 값은 여기서 0 으로 돌아간다
    S.cursor = -1;
    S.cull = { near: 0, solved: 0, missedNear: 0, offSolvedMax: 0, enterJump: 0, steadyJump: 0 };
    for (const a of S.all) Object.assign(a, { seen: false, steady: null, wasFar: false, enterLeft: 0 });
  },
  step(dt, ctx) {
    const g = ctx.game, o = ctx.data.map.origin_gdd, w = g.wind, p = g.player, pw = gddToWorld(p.x, p.y, o);
    const q = ctx.quality && ctx.quality.tier; // 품질 단계의 옷자락 하위 스텝 수(T16). 단계가 바뀐 스텝에 한 번 건다
    if (q && q !== S.q) { S.q = q; for (const a of S.all) { if (a.garment) a.garment.sub = q.garment_sub; for (const c of a.cloths) c.sub = q.cloth_sub; } }
    S.wind.set(w.vec[0], w.vec[1], w.vec[2]);
    placeActor(S.player, pw.X, pw.Y, p.ang); setSkin(S.player, facingToSkin(p.facingDeg)); setMoveBlend(S.player, p.blend);
    S.npcs.forEach((a, i) => {
      const n = g.npcs[i], q = gddToWorld(n.x, n.y, o);
      placeActor(a, q.X, q.Y, (n.facingDeg * Math.PI) / 180); setSkin(a, facingToSkin(n.facingDeg));
    });
    // 화면 사각형과 여유 사각형은 GDD 의 발 자리로 판정한다. 카메라 시스템이 이 스텝의 view 를 이미 고쳤다
    const box = screenBox(g.view, ctx.cfg.view, ctx.data.map.camera, o), at = [p, ...g.npcs];
    const near = at.map((q) => inBox(box, q.x, q.y, CLOTH_MARGIN_M)), pk = pickSolve(near, S.cursor), C = S.cull;
    S.cursor = pk.cursor;
    let ms = 0, solved = 0, offSolved = 0;
    S.all.forEach((a, i) => {
      a.on = inBox(box, at[i].x, at[i].y);
      ms += stepActor(a, dt, S.wind, w.t, pk.solve[i]);
      if (pk.solve[i]) { fillSample(a); solved++; if (!near[i]) offSolved++; } else if (near[i]) C.missedNear++;
      watchJump(a, near[i], C);
    });
    S.clothMs = ms; S.clothSolved = solved;
    Object.assign(C, { near: near.filter(Boolean).length, solved, offSolvedMax: Math.max(C.offSolvedMax, offSolved) });
    watchPush(S.watch, S.all.map((a) => a.skinned.skeleton.boneMatrices), S.all.map((a) => a.sample));
    shadows(ctx);
  },
  state(ctx) {
    const scene = ctx.three.scene, inScene = (obj) => { while (obj.parent) obj = obj.parent; return obj === scene; };
    const live = S.npcs.filter((a) => inScene(a.skinned)), c = watchCount(S.watch);
    return {
      npc: {
        count: live.length,
        skeletons: new Set(live.map((a) => a.skinned.skeleton.bones[0])).size,
        hiddenParts: live.reduce((n, a) => n + Object.values(a.parts).flat().filter((obj) => !obj.visible).length, 0),
      },
      anim: { frozen: c.frozen },
      wind: { cloths: c.cloths, nan: c.nan, ...S.cull },
      player: { anim: topClip(S.player) },
    };
  },
  perf() {
    return { cloth_ms: S.clothMs, cloth_solved: S.clothSolved };
  },
};

// 옷자락 표본의 자리: 옷마다 (정점 전체의 평균 벗어남 3) + (가장 많이 흔들리는 정점 PICK 개 × 3).
// 평균은 정점 하나라도 수가 아니면 수가 아니게 되므로, 전체 정점의 수 아님을 한 값으로 잡는다.
function samplePicks(a) {
  const sets = [];
  const top = (n, score) => Array.from({ length: n }, (_, j) => j).sort((i, j) => score(j) - score(i)).slice(0, PICK);
  if (a.garment && a.garment.ok && a.garment.n > 0) sets.push({ src: a.garment, pick: top(a.garment.n, (j) => a.garment.loose[j]) });
  for (const c of a.cloths) sets.push({ src: c, pick: top(c.n, (j) => -c.pin[j]) });
  return { sets, size: sets.reduce((s, e) => s + 3 + 3 * e.pick.length, 0) };
}

// 옷이 튀는지: 옷자락 표본이 한 스텝에 바뀐 크기(값 하나의 가장 큰 차, m)를 둘로 나눠 가장 큰 값을 쌓는다.
// enterJump = 여유 사각형 밖에 있다가 화면 사각형에 들어온 인물의 들어온 뒤 ENTER_STEPS 스텝, steadyJump = 처음부터 줄곧 화면 안이던 인물.
function watchJump(a, near, C) {
  if (!near) a.wasFar = true;
  if (a.on && a.wasFar) { a.wasFar = false; a.enterLeft = ENTER_STEPS; }
  a.steady = a.steady === null ? a.on : a.steady && a.on;
  let d = 0;
  for (let k = 0; k < a.sample.length; k++) d = Math.max(d, Math.abs(a.sample[k] - a.prev[k]));
  if (a.seen) { // 처음 스텝은 앞 표본이 없다(다시 하기 전의 표본이다)
    if (a.enterLeft > 0) C.enterJump = Math.max(C.enterJump, d);
    if (a.steady) C.steadyJump = Math.max(C.steadyJump, d);
  }
  if (a.enterLeft > 0) a.enterLeft--;
  a.prev.set(a.sample); a.seen = true;
}

// 옷자락이 뼈가 정한 자리에서 벗어난 만큼(x - tg, 세계 좌표 m)을 읽는다
function fillSample(a) {
  const s = a.sample; let k = 0;
  for (const { src, pick } of a.pick.sets) {
    const { x, tg, n } = src; let mx = 0, my = 0, mz = 0;
    for (let j = 0; j < n * 3; j += 3) { mx += x[j] - tg[j]; my += x[j + 1] - tg[j + 1]; mz += x[j + 2] - tg[j + 2]; }
    s[k++] = mx / n; s[k++] = my / n; s[k++] = mz / n;
    for (const j of pick) { s[k++] = x[j * 3] - tg[j * 3]; s[k++] = x[j * 3 + 1] - tg[j * 3 + 1]; s[k++] = x[j * 3 + 2] - tg[j * 3 + 2]; }
  }
}

// 그림자 드리우는 몸: 초점에서 가까운 차례로, 화면 가로(base_view_m / zoom) 안의 인물을 올린다(T04 그대로).
// 발밑 그늘: 화면 사각형 안(a.on, 이 스텝에 셈) 인물만 셰이더 자리 AO_SLOTS 개를 나눠 받는다(T11). 화면 밖 인물은 받지 않는다.
function shadows(ctx) {
  const v = ctx.game.view, f = gddToWorld(v.x, v.y, ctx.data.map.origin_gdd), reach = ctx.cfg.view.base_view_m / v.zoom;
  const { casters, feet } = ctx.three, t = S.tmp;
  for (const a of S.all) a.dist = Math.hypot(a.group.position.x - f.X, a.group.position.y - f.Y);
  S.order.sort((p, q) => p.dist - q.dist);
  casters.length = 0; feet.length = 0;
  for (const a of S.order) {
    if (a.dist > reach) break;
    const P = a.group.position;
    a.caster.c.set(P.x, P.y, BODY_Z); casters.push(a.caster);
  }
  for (const a of S.all) {
    if (!a.on) continue;
    const P = a.group.position;
    a.shade[0].p.set(P.x, P.y, 0);
    a.feet.forEach((b, i) => {
      b.getWorldPosition(t);
      const e = a.shade[i + 1]; e.p.set(t.x, t.y, 0); e.w = FOOT.w * (1 - Math.min(1, Math.max(0, (t.z - FOOT.z0) / FOOT.dz)));
    });
  }
  for (const { who, k } of assignShade(S.all.map((a) => ({ onScreen: a.on, n: a.shade.length })), AO_SLOTS)) feet.push(S.all[who].shade[k]);
}
