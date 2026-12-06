// 전령 시스템. 입력을 이동과 충돌에 넘겨 ctx.game.player 를 고친다. 노드 player(x·y·speed·facingDeg·range)와 collision(overlap)을 낸다. TDD 2.2절, 2.3절, 6.2절.
// 걷는 화면(screen === 'play')에서만 입력을 받는다. 동작 섞임(blend)은 actors 가 읽는다. 시스템 순서는 actors 보다 앞이다.
import { createMover, stepMove, settleMove, standBlend } from '../logic/move.js';
import { buildBodies, moveCircle, overlapCount, walkGdd } from '../logic/collide.js';

const CHARS = 'assets/chars/';
let S = null;

// 동작 한 주기의 길이(초). actors 가 읽는 길이와 같게, 시작 시각을 0 으로 자른 뒤의 길이를 쓴다(render/actor.js loadModel).
const clipSeconds = (gltf, name) => {
  const c = gltf.animations.find((a) => a.name === name);
  return Math.max(...c.tracks.map((t) => t.times[t.times.length - 1] - t.times[0]));
};

export default {
  name: 'player',
  async load(ctx, loader) {
    const dir = `${CHARS}${ctx.data.placement.player.model}/`, char = await loader.json(`${dir}char.json`), gltf = await loader.glb(dir + char.glb);
    S = { cycle: { walkSec: clipSeconds(gltf, 'Walk'), runSec: clipSeconds(gltf, 'Run'), walkMps: char.clips.Walk.speed_mps, runMps: char.clips.Run.speed_mps } };
  },
  reset(ctx) {
    const g = ctx.game, p = g.player, walk = walkGdd(ctx.data.map);
    const bodies = buildBodies(ctx.data.map, g.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, r: n.r })));
    S.m = createMover(p.x, p.y, p.facingDeg);
    Object.assign(S, { bodies, walk, overlap: 0, range: { xMin: p.x, xMax: p.x, yMin: p.y, yMax: p.y } });
    Object.assign(p, { blend: standBlend(), moving: false, speed: 0 });
  },
  step(dt, ctx) {
    const g = ctx.game, p = g.player, inp = ctx.input, o = { mv: ctx.cfg.move, cam: ctx.data.map.camera, cycle: S.cycle, lock: g.lock };
    const playing = g.screen === 'play', r = o.mv.player_r;
    const read = playing ? { ix: inp.axis('move_left', 'move_right'), iy: inp.axis('move_down', 'move_up'), run: inp.held('run') } : { ix: 0, iy: 0, run: false };
    const prev = S.m, next = stepMove(prev, read, dt, { ...o, lock: playing ? o.lock : { ...o.lock, move: true } });
    const to = moveCircle(prev, next, r, S.bodies, S.walk);
    S.m = settleMove(prev, { ...next, x: to.x, y: to.y }, dt, o);
    const m = S.m;
    Object.assign(p, { x: m.x, y: m.y, facingDeg: m.facingDeg, ang: m.ang, speed: m.speed, moving: m.moving, blend: m.blend });
    const R = S.range;
    R.xMin = Math.min(R.xMin, m.x); R.xMax = Math.max(R.xMax, m.x); R.yMin = Math.min(R.yMin, m.y); R.yMax = Math.max(R.yMax, m.y);
    if (overlapCount(m, r, S.bodies, S.walk) > 0) S.overlap++;
  },
  state(ctx) {
    const p = ctx.game.player;
    return { player: { x: p.x, y: p.y, speed: p.speed, facingDeg: p.facingDeg, range: { ...S.range } }, collision: { overlap: S.overlap } };
  },
};
