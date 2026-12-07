// 카메라 시스템. 휠로 배율을 바꾸고 초점이 전령을 따라가게 ctx.game.view 를 고친다. 노드 camera 를 낸다. TDD 2.2절, 3.3절, 5.4절, 6.2절.
// T14: 따라가기는 logic/zoom.js edgeStep 이다 — 화면이 조각 밖으로 나가지 않게 초점을 설 자리로 당기고, 그래도 모자라면 배율을 그만큼만 키운다(0.3배 대비).
// 시스템 순서는 player 뒤, world 앞이다. world 가 이 스텝의 view 로 three 카메라를 맞추고 그린다.
// 노드 값은 정한 값이 아니라 three 카메라의 실제 값과 장면에 실제로 붙은 조각에서 따로 센다. 한 프레임 앞선 값이다(world.render 가 step 뒤에 카메라를 맞춘다).
import * as THREE from 'three';
import { createZoom, stepZoom, coverBlocks, edgeStep } from '../logic/zoom.js';
import { cellRects, covered } from '../logic/camera.js';
import { screenToFloor, worldToGdd, gddToWorld, worldToScreen } from '../logic/coords.js';

let S = null;

// 장면에 붙은 조각 사각형(m, (u, v) 평면)과 three 카메라의 실제 축·자리·크기
function measure(ctx) {
  const cam = ctx.three.camera, q = cam.quaternion;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  if (!S.meshes) { S.meshes = []; ctx.three.scene.traverse((o) => { if (o.isMesh && o.userData.near !== undefined) S.meshes.push(o); }); }
  const rects = S.meshes.map((m) => { const u = m.position.dot(right), v = m.position.dot(up), h = m.scale.x / 2, k = m.scale.y / 2; return { u0: u - h, v0: v - k, u1: u + h, v1: v + k }; });
  const vw = cam.right - cam.left, vh = cam.top - cam.bottom, u = cam.position.dot(right), v = cam.position.dot(up);
  const floor = screenToFloor(u, v, { right: [right.x, right.y, right.z], up: [up.x, up.y, up.z] }), g = worldToGdd(floor.X, floor.Y, ctx.data.map.origin_gdd);
  const outside = !covered({ u0: u - vw / 2, v0: v - vh / 2, u1: u + vw / 2, v1: v + vh / 2 }, rects);
  return { zoom: ctx.cfg.view.base_view_m / vw, vw, yaw: (Math.atan2(right.y, right.x) * 180) / Math.PI, pitch: (-Math.asin(fwd.z) * 180) / Math.PI, x: g.x, y: g.y, outside };
}

export default {
  name: 'camera',
  reset(ctx) {
    const v = ctx.game.view;
    const rects = cellRects(ctx.data.map.cells);
    S = { z: createZoom(ctx.cfg.zoom.start), boost: 1, blocks: S?.blocks ?? coverBlocks(rects), ever: false, meshes: S && S.meshes };
    v.zoom = S.z.zoom;
  },
  step(dt, ctx) {
    const g = ctx.game, v = g.view, cfg = ctx.cfg, map = ctx.data.map;
    // 휠은 걷는 화면에서만 받는다(제목·대화·끝에서는 버린다). 잠금(lock.zoom)이어도 버린다
    S.z = stepZoom(S.z, ctx.input.wheelDY, dt, cfg.zoom, g.lock.zoom || g.screen !== 'play');
    // 초점·전령을 화면 평면 (u, v) 로. 여유 m 은 배경 그림 한 화소(부동소수 이음매 틈)
    const uv = (x, y) => { const w = gddToWorld(x, y, map.origin_gdd), s = worldToScreen(w.X, w.Y, 0, map.camera); return { u: s.u, v: s.v }; };
    const c = uv(v.x, v.y), p = uv(g.player.x, g.player.y);
    const r = edgeStep({ u: c.u, v: c.v, boost: S.boost }, p, S.z.zoom, dt, { blocks: S.blocks, z: cfg.zoom, view: cfg.view, k: cfg.camera.follow, keep: cfg.camera.keep, rate: cfg.camera.edge_rate, m: 1 / map.px_per_m });
    const fw = screenToFloor(r.u, r.v, map.camera), fg = worldToGdd(fw.X, fw.Y, map.origin_gdd);
    v.x = fg.x; v.y = fg.y; v.zoom = r.zoom; S.boost = r.boost;
    if (ctx.three && measure(ctx).outside) S.ever = true;
  },
  state(ctx) {
    const m = measure(ctx);
    return { camera: { zoom: m.zoom, zoomTarget: S.z.target, viewWidthM: m.vw, yawDeg: m.yaw, pitchDeg: m.pitch, outside: m.outside, outsideEver: S.ever || m.outside, focusX: m.x, focusY: m.y } };
  },
};
