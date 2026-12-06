// 세계 시스템. 렌더러·조각·빛·눈과 불을 묶어 읽고 그린다. 바람 값을 스텝마다 ctx.game.wind 에 낸다. TDD 2.2절, 2.3절, 3절.
// 읽은 그림은 renderer.initTexture 로 바로 GPU 에 올린다. ctx.game.view 를 따라 그리기만 한다(카메라 따라가기는 T06).
// ctx.game.cover 가 참이면 장면을 그리지 않는다(컷이 화면을 다 덮는 동안).
import * as THREE from 'three';
import { createStage, placeCamera, V3 } from '../render/stage.js';
import { createCells, cellUniforms, prepTexture, depthTexture } from '../render/cells.js';
import { ShadowRig, makeProbeTexture } from '../render/lighting.js';
import { createFx, stepFx, updateFx } from '../render/fx.js';
import { pickLights } from '../logic/lights.js';
import { windStep, windStart } from '../logic/wind.js';
import { gddToWorld } from '../logic/coords.js';
import { screenBox, inBox, AO_SLOTS } from '../logic/cull.js';

const MAP = 'assets/map/';
const SHADOW_RADII = [0.22, 0.22, 0.22, 0.22, 0.12, 0.12, 0.6]; // 광원 반지름(m), 화로 넷·횃불 둘·달(시험 main.js:86)
const PIT_SCALE = { fire: 1.0, torch: 0.42 };                    // 불꽃 크기(시험 main.js:193)
const CHAR_Z = 0.9;                                              // 인물 몸 가운데 높이(시험 main.js:313, :327)

let S = null; // 이 시스템의 것. 장면은 쪽마다 하나다

export default {
  name: 'world',
  async load(ctx, loader) {
    const map = ctx.data.map, st = createStage(document.getElementById('view'), map.camera, ctx.cfg.view);
    const { renderer } = st, flin = renderer.extensions.has('OES_texture_float_linear');
    let texBytes = 0;
    const up = (t, bpp) => { renderer.initTexture(t); const im = t.image; texBytes += im.width * im.height * bpp; return t; };
    const tex = (f, srgb) => loader.texture(MAP + f).then((t) => up(prepTexture(t, srgb), 4));
    const files = {};
    const jobs = map.cells.map(async (c) => {
      const near = !!(c.depth && c.light);
      const [color, depth, light] = await Promise.all([
        tex(c.color, true),
        near ? loader.bin(MAP + c.depth).then((b) => up(depthTexture(b, c.depth_px, flin), 4)) : null,
        near ? tex(c.light, false) : null,
      ]);
      files[c.id] = { color, depth, light };
    });
    const [probeJ] = await Promise.all([loader.json(MAP + map.probe), ...jobs]);
    const probe = makeProbeTexture(probeJ); up(probe.tex, 8);
    S = { st, files, probe, texBytes };
  },
  init(ctx) {
    const map = ctx.data.map, { st } = S, scene = st.scene;
    const gi = (g) => map.light_groups.indexOf(g);
    // 활성 광원 자리 6개(화로 묶음 넷, 횃불 한 쌍). 셰이더·그림자·눈이 같은 Vector3 들을 나눠 쓴다
    const lp = Array.from({ length: 6 }, () => new THREE.Vector3());
    const moon = map.lights.find((l) => l.kind === 'moon'), moonTo = V3(moon.dir).negate().normalize();
    const rig = new ShadowRig(lp, moonTo, SHADOW_RADII);
    const U = cellUniforms(st, map.camera, lp, moonTo, rig);
    const cells = createCells(st, map, S.files, U);
    scene.add(cells.group);
    const pits = [...map.fires.map((f) => ({ pos: f.pos, scale: PIT_SCALE.fire, group: gi(f.group) })),
      ...map.torches.map((f) => ({ pos: f.pos, scale: PIT_SCALE.torch, group: gi(f.group) }))];
    const fx = createFx(scene, st.camera, lp, pits);
    // 인물 재질이 함께 쓰는 값(시험 main.js:89~90 의 기본값). T04 가 charMaterial(ctx.three.lightU, ...)로 쓴다
    const lightU = Object.assign({ uFwd: U.uFwd, uLp: U.uLp, uFlick: U.uFlick, uMoonTo: U.uMoonTo, uRhoG: { value: 0.10 }, uSkyFill: { value: 0.03 },
      uBounce: { value: 0.35 }, uExpo: { value: 1.0 } }, S.probe.uniforms, rig.uniforms);
    Object.assign(S, { lp, rig, U, cells, fx, char: new THREE.Vector3(), lightKey: '', shade: { onScreen: 0, shaded: 0, slots: AO_SLOTS } });
    ctx.three = { renderer: st.renderer, scene, camera: st.camera, composer: st.composer, casters: [], feet: [], lightU };
  },
  warm(ctx) {
    const { st } = S, v = ctx.game.view ?? { x: ctx.data.map.origin_gdd.x, y: ctx.data.map.origin_gdd.y, zoom: ctx.cfg.zoom.start };
    const w = gddToWorld(v.x, v.y, ctx.data.map.origin_gdd);
    placeCamera(st, w.X, w.Y, v.zoom, ctx.data.map.px_per_m);
    st.renderer.compile(st.scene, st.camera);
  },
  reset(ctx) {
    S.fx.hazePhase = 0;
    S.wind = windStart();
    stepFx(S.fx, S.st, S.wind, 0);
    ctx.game.wind = pubWind(S.wind);
  },
  step(dt, ctx) {
    S.wind = windStep(S.wind, dt);
    stepFx(S.fx, S.st, S.wind, dt);
    ctx.game.wind = pubWind(S.wind);
  },
  render(ctx) {
    if (ctx.game.cover) return; // 컷이 화면을 다 덮는 동안은 그리지 않는다
    const map = ctx.data.map, { st, U, rig, lp, fx, wind } = S, view = ctx.game.view;
    const f = gddToWorld(view.x, view.y, map.origin_gdd);
    placeCamera(st, f.X, f.Y, view.zoom, map.px_per_m);
    // 묶음마다 초점에 가장 가까운 광원(TDD 3.1절)
    const pick = pickLights(map.lights, map.light_groups, f.X, f.Y);
    const act = [pick.fire0[0], pick.fire1[0], pick.fire2[0], pick.fire3[0], pick.torch[0], pick.torch[1] ?? pick.torch[0]];
    const key = act.map((l) => l.id).join();
    if (key !== S.lightKey) { act.forEach((l, i) => lp[i].set(l.pos[0], l.pos[1], l.pos[2])); rig.moveLights(); S.lightKey = key; }
    // 바람·깜빡임
    U.uTime.value = wind.t; U.uGust.value = wind.gust; U.uWindPhase.value = wind.phase; U.uWindDir.value.set(Math.cos(wind.wa), Math.sin(wind.wa));
    for (let i = 0; i < 6; i++) U.uFlick.value[i] = wind.flicker[i];
    // 그림자 드리우는 몸과 발밑 그늘(인물 시스템이 ctx.three 에 올린다)
    rig.update(ctx.three.casters);
    const AO = U.uAO.value, AR = U.uAOr.value, got = new Set(); let ai = 0;
    for (const ft of ctx.three.feet) { if (ai >= AO_SLOTS) break; AO[ai].set(ft.p.x, ft.p.y, ft.p.z, ft.w); AR[ai++] = ft.r; if (ft.w > 0) got.add(ft.who); }
    for (; ai < AO_SLOTS; ai++) AO[ai].w = 0;
    // 노드 shade: 화면 안 인물(전령이 0번, NPC 가 1번부터)을 따로 세고, 그 가운데 유니폼에 무게 > 0 으로 써 넣은 인물을 센다
    const box = screenBox(view, ctx.cfg.view, map.camera, map.origin_gdd), people = [ctx.game.player, ...(ctx.game.npcs ?? [])];
    let onScreen = 0, shaded = 0;
    people.forEach((q, who) => { if (q && inBox(box, q.x, q.y)) { onScreen++; if (got.has(who)) shaded++; } });
    Object.assign(S.shade, { onScreen, shaded });
    const p = ctx.game.player, pw = p ? gddToWorld(p.x, p.y, map.origin_gdd) : f;
    S.char.set(pw.X, pw.Y, CHAR_Z);
    updateFx(fx, st, wind, S.char, view.zoom);
    st.grade.uniforms.uTime.value = wind.t;
    st.renderer.info.reset();
    rig.render(st.renderer, st.scene);
    st.composer.render();
  },
  state() {
    const { st, cells } = S, mem = st.renderer.info.memory, c = st.renderer.domElement;
    return { shade: { ...S.shade }, render: { textures: mem.textures, geometries: mem.geometries, width: c.width, height: c.height, cells: cells.meshes.length, farCells: cells.far } };
  },
  perf() {
    const { st } = S, r = st.renderer.info.render, mem = st.renderer.info.memory;
    return { draw_calls: r.calls, triangles: r.triangles, textures: mem.textures, geometries: mem.geometries, tex_mb: S.texBytes / 1048576 };
  },
};

// ctx.game.wind = { t, gust, vec, phase, flicker }(TDD 2.3절). 인물 시스템이 읽는다
const pubWind = (w) => ({ t: w.t, gust: w.gust, vec: w.vec, phase: w.phase, flicker: w.flicker });
