// 세계 시스템. 렌더러·조각·빛·눈과 불을 묶어 읽고 그린다. 바람 값을 스텝마다 ctx.game.wind 에 낸다. TDD 2.2절, 2.3절, 3절.
// 읽은 그림은 renderer.initTexture 로 바로 GPU 에 올린다. ctx.game.view 를 따라 그리기만 한다(카메라 따라가기는 T06).
// ctx.game.cover 가 참이면 장면을 그리지 않는다(컷이 화면을 다 덮는 동안).
// 품질 단계(T16): load 에서 logic/quality.js 로 고른 단계를 ctx.quality = { name, source, tier } 에 두고 렌더러·눈·조각·그림자에 건다(옷자락은 actors 가 tier 를 읽는다).
// 자동 측정: 저장값도 ?quality 도 없는 첫 실행이면 frame 에서 걷는 화면의 프레임 간격을 재어 느리면 low 로 바꾸고 결과를 localStorage 에 적는다.
// 탭 숨김은 document.visibilityState 로 가리고, 보이기 바뀐(visibilitychange) 뒤 첫 프레임(숨긴 동안이 들어간 간격)은 세지 않는다.
// ?fps=1 이면 왼쪽 위에 fps·프레임 시간·CPU·GPU(EXT_disjoint_timer_query_webgl2 가 있으면)·품질 단계를 보이고, 측정용으로 window.__bridge 를 연다.
import * as THREE from 'three';
import { createStage, placeCamera, setRenderScale, V3 } from '../render/stage.js';
import { createCells, cellUniforms, setCellQuality, prepTexture, depthTexture } from '../render/cells.js';
import { ShadowRig, makeProbeTexture } from '../render/lighting.js';
import { createFx, stepFx, updateFx, setFxQuality } from '../render/fx.js';
import { pickQuality, createProbe, probeFrame } from '../logic/quality.js';
import { QA } from '../qa-bridge.js';
import { createFpsMeter, fpsText } from '../ui/fps.js';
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
    const Q = ctx.cfg.quality, url = new URLSearchParams(location.search);
    let stored = null; try { stored = localStorage.getItem(Q.storage_key); } catch { /* 저장소를 못 쓰면 저장값 없음 */ }
    const pick = pickQuality({ param: url.get('quality'), stored, qa: QA.active }, Q);
    ctx.quality = { name: pick.name, source: pick.source, tier: Q.tiers[pick.name] };
    const map = ctx.data.map, st = createStage(document.getElementById('view'), map.camera, ctx.cfg.view, ctx.quality.tier);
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
    S = { st, files, probe, texBytes, auto: pick.probe ? createProbe() : null, fpsOn: url.get('fps') === '1', shown: false };
    if (S.auto) addEventListener('visibilitychange', () => { S.shown = true; }); // 다음 프레임 간격에 숨긴 시간이 들어 있다
  },
  init(ctx) {
    const map = ctx.data.map, { st } = S, scene = st.scene;
    const gi = (g) => map.light_groups.indexOf(g);
    // 활성 광원 자리 6개(화로 묶음 넷, 횃불 한 쌍). 셰이더·그림자·눈이 같은 Vector3 들을 나눠 쓴다
    const lp = Array.from({ length: 6 }, () => new THREE.Vector3());
    const moon = map.lights.find((l) => l.kind === 'moon'), moonTo = V3(moon.dir).negate().normalize();
    const rig = new ShadowRig(lp, moonTo, SHADOW_RADII, ctx.quality.tier.shadow_tile);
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
    setCellQuality(U, ctx.quality.tier); setFxQuality(fx, ctx.quality.tier);
    if (S.fpsOn) {
      const gl = st.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      S.meter = createFpsMeter(document.getElementById('ui'), ctx.cfg.debug.fps_style);
      S.gpuT = ext ? { gl, ext, active: null, pending: [], free: [], sum: 0, n: 0 } : null;
      S.win = { t: 0, frames: 0, ms: 0, msMax: 0, cpu: 0 };
      window.__bridge = { ctx, setQuality: (name) => applyQuality(ctx, name, 'debug'), gpuTimer: !!ext, stats: () => S.lastWin, auto: () => S.autoResult ?? null };
    }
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
    if (S.gpuT) gpuBegin(S.gpuT);
    rig.render(st.renderer, st.scene);
    st.composer.render();
    if (S.gpuT) gpuEnd(S.gpuT);
  },
  // 화면 주사율 루프에서만(핵 T16). 자동 측정과 ?fps=1 표시
  frame(ctx, info) {
    const g = ctx.game;
    if (S.auto && !S.auto.done) {
      const visible = document.visibilityState === 'visible', fresh = S.shown;
      if (visible) S.shown = false;
      const a = probeFrame(S.auto, info.ms, g.screen === 'play' && !g.cover && visible && !fresh, ctx.cfg.quality.auto);
      if (a.done) {
        try { localStorage.setItem(ctx.cfg.quality.storage_key, a.verdict); } catch { /* 저장 못 하면 다음 실행에 다시 잰다 */ }
        S.autoResult = { median: a.median, frames: a.samples.length, verdict: a.verdict };
        if (a.verdict !== ctx.quality.name) applyQuality(ctx, a.verdict, 'auto');
      }
    }
    if (S.meter) meterFrame(ctx, info);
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

// 품질 단계를 바꾼다(자동 전환·측정용). 안쪽 해상도·MSAA·눈 수·시차 층·그림자 지도 크기는 여기서, 옷자락 하위 스텝은 actors 가 ctx.quality.tier 로 읽는다
function applyQuality(ctx, name, source) {
  const tier = ctx.cfg.quality.tiers[name];
  if (!tier) return false;
  ctx.quality = { name, source, tier };
  setRenderScale(S.st, tier); setCellQuality(S.U, tier); setFxQuality(S.fx, tier); S.rig.setTile(tier.shadow_tile);
  return true;
}

// GPU 시간(EXT_disjoint_timer_query_webgl2). 쿼리는 하나씩만 열 수 있고 결과는 몇 프레임 뒤에 나온다. 끊김(disjoint)이 난 값은 버린다
function gpuBegin(T) {
  if (T.active) return;
  T.active = T.free.pop() || T.gl.createQuery(); T.gl.beginQuery(T.ext.TIME_ELAPSED_EXT, T.active);
}
function gpuEnd(T) {
  if (!T.active) return;
  T.gl.endQuery(T.ext.TIME_ELAPSED_EXT); T.pending.push(T.active); T.active = null;
}
function gpuPoll(T) {
  const gl = T.gl;
  while (T.pending.length && gl.getQueryParameter(T.pending[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = T.pending.shift();
    if (!gl.getParameter(T.ext.GPU_DISJOINT_EXT)) { T.sum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; T.n++; }
    T.free.push(q);
  }
}
function meterFrame(ctx, info) {
  const w = S.win;
  if (S.gpuT) gpuPoll(S.gpuT);
  if (!(info.ms > 0)) return;
  w.t += info.ms / 1000; w.frames++; w.ms += info.ms; w.msMax = Math.max(w.msMax, info.ms); w.cpu += info.cpuMs;
  if (w.t < ctx.cfg.debug.fps_every_s) return;
  const T = S.gpuT, gpu = T && T.n ? T.sum / T.n : null;
  S.meter.set(fpsText({ ...w, gpu, quality: ctx.quality.name, source: ctx.quality.source }));
  S.lastWin = { fps: (1000 * w.frames) / w.ms, ms: w.ms / w.frames, msMax: w.msMax, cpu: w.cpu / w.frames, gpu, quality: ctx.quality.name };
  Object.assign(w, { t: 0, frames: 0, ms: 0, msMax: 0, cpu: 0 });
  if (T) { T.sum = 0; T.n = 0; }
}

// ctx.game.wind = { t, gust, vec, phase, flicker }(TDD 2.3절). 인물 시스템이 읽는다
const pubWind = (w) => ({ t: w.t, gust: w.gust, vec: w.vec, phase: w.phase, flicker: w.flicker });
