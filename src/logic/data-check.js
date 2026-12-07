// 데이터 검사(순수). 데이터 네 개와 manifest.json 의 형식과 규칙을 보고 오류 문장의 목록을 낸다. 빈 목록이 통과다. TDD 4.2~4.4절.
// 기하는 전부 GDD 좌표다. manifest 의 충돌체는 세계 좌표라서 origin_gdd 를 더해 쓴다.
import { checkQuality } from './quality.js';

// 틈 규칙 [안] TDD 4.3절: 전령 몸 폭(2 × player_r)보다 좁거나, 거기에 여유를 더한 값 이상이다.
export const GAP_SLACK = 0.3;
const UI_KEYS = ['loading', 'title', 'tagline', 'press_any', 'hint_move', 'hint_more', 'talk_marker', 'goal_head', 'goal_escort', 'goal_guard', 'skip', 'end_title', 'end_restart'];
// config 에서 수여야 하는 값(TDD 4.1절). fonts 는 글꼴 목록(가족마다 [{url, weight}])이라 따로 본다.
const CFG_NUMS = {
  view: ['width_px', 'height_px', 'base_view_m'], zoom: ['min', 'max', 'start', 'wheel_k', 'follow'], camera: ['follow'],
  move: ['walk', 'run', 'accel', 'turn', 'blocked_damp', 'stop_eps', 'player_r', 'npc_r'], interact: ['on_m', 'off_m', 'turn_s', 'cooldown_s'],
  dialogue: ['fade_out_s', 'fade_in_s', 'line_in_s', 'lock_s', 'cut_cross_s', 'cut_grow', 'skip_hold_s'], hint: ['more_s'], watch: ['window_steps', 'pose_eps', 'cloth_eps_m'],
  loop: ['sub_dt', 'max_sub', 'eps', 'budget_ms'], // T16: 화면 주사율 루프의 하위 스텝(logic/substep.js)
};
const EPS = 1e-9;

// 점에서 상자까지의 거리. 안이면 0. 상자는 중심(cx, cy), 반폭 hx·hy, 반시계로 rot_deg 만큼 돌아 있다.
function distPointBox(px, py, b) {
  const t = ((b.rot_deg ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const dx = px - b.cx, dy = py - b.cy;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  return Math.hypot(Math.max(Math.abs(lx) - b.hx, 0), Math.max(Math.abs(ly) - b.hy, 0));
}

// 원(NPC·전령)과 다른 충돌체 사이의 틈. 음수면 겹친다. 상자 속에 중심이 들면 -r 로 친다.
export function gapCircleTo(circle, other) {
  const { cx, cy, r } = circle;
  if (other.shape === 'circle') return Math.hypot(cx - other.cx, cy - other.cy) - r - other.r;
  return distPointBox(cx, cy, other) - r;
}

export const collidersGdd = (map) => map.colliders.map((c) => ({ ...c, cx: c.cx + map.origin_gdd.x, cy: c.cy + map.origin_gdd.y }));
export const walkGdd = (map) => ({
  x: map.walk.x.map((v) => v + map.origin_gdd.x),
  y: map.walk.y.map((v) => v + map.origin_gdd.y),
});

export function checkDialogue(d) {
  const err = [];
  if (d.version !== 1) err.push('dialogue: version 이 1 이 아니다');
  for (const [id, dlg] of Object.entries(d.dialogues ?? {})) {
    if (!d.speakers?.[dlg.with]) err.push(`${id}: with ${dlg.with} 가 speakers 에 없다`);
    if (!dlg.lines?.length) err.push(`${id}: 줄이 없다`);
    (dlg.lines ?? []).forEach((l, i) => {
      if (!d.speakers?.[l.speaker]) err.push(`${id} ${i + 1}번째 줄: 없는 말하는 이 ${l.speaker}`);
      if (!d.cuts?.[l.cut]) err.push(`${id} ${i + 1}번째 줄: 없는 컷 ${l.cut}`);
      if (typeof l.text !== 'string' || !l.text) err.push(`${id} ${i + 1}번째 줄: 대사가 비었다`);
    });
  }
  return err;
}

// 배치 규칙(TDD 4.3절): y 범위, NPC 끼리 간격, 틈, 말 걸 자리. 숫자는 manifest 와 config 에서 읽는다.
export function checkPlacement(pl, map, cfg, dialogue) {
  const err = [];
  if (pl.version !== 1) err.push('placement: version 이 1 이 아니다');
  const npcR = cfg.move.npc_r, playerR = cfg.move.player_r;
  const walk = walkGdd(map), cols = collidersGdd(map), npcs = pl.npcs ?? [];
  const yMax = walk.y[1] - npcR;
  const circle = (n) => ({ id: n.id, shape: 'circle', cx: n.x, cy: n.y, r: npcR });
  const ids = new Set();
  for (const n of npcs) {
    if (ids.has(n.id)) err.push(`npc ${n.id}: id 가 겹친다`);
    ids.add(n.id);
    if (Math.abs(n.y) > yMax + EPS) err.push(`자리 ${n.id}: y ${n.y} 가 ±${yMax.toFixed(2)} 를 넘는다`);
    if (n.facing_deg % 45 !== 0) err.push(`npc ${n.id}: facing_deg ${n.facing_deg} 가 45 의 배수가 아니다`);
    if (!(n.phase >= 0 && n.phase < 1)) err.push(`npc ${n.id}: phase ${n.phase} 가 0 이상 1 미만이 아니다`);
    for (const k of ['talk', 'talk_again']) {
      if (n[k] && !dialogue?.dialogues?.[n[k]]) err.push(`npc ${n.id}: ${k} ${n[k]} 가 대화에 없다`);
    }
  }
  const lo = 2 * playerR, hi = lo + GAP_SLACK;
  const band = (gap, a, b) => {
    if (gap < -EPS) err.push(`겹침 ${a}-${b}: ${gap.toFixed(2)} m`);
    else if (gap >= lo - EPS && gap < hi - EPS) err.push(`틈 ${a}-${b}: ${gap.toFixed(2)} m 가 ${lo.toFixed(1)} 이상 ${hi.toFixed(1)} 미만이다`);
  };
  npcs.forEach((n, i) => {
    const c = circle(n);
    for (const o of npcs.slice(i + 1)) {
      const d = Math.hypot(n.x - o.x, n.y - o.y);
      if (d < 2 * npcR - EPS) err.push(`자리 ${n.id}-${o.id}: ${d.toFixed(2)} m 로 ${(2 * npcR).toFixed(1)} m 안이다`);
      else band(gapCircleTo(c, circle(o)), n.id, o.id);
    }
    for (const o of cols) band(gapCircleTo(c, o), n.id, o.id);
    // 난간은 걷는 범위 끝(y ±3.7)에 선 벽이다
    for (const [id, gap] of [['rail_n', walk.y[1] - n.y - npcR], ['rail_s', n.y - walk.y[0] - npcR]]) band(gap, n.id, id);
  });
  // 말 걸 자리: 말 걸 수 있는 인물 둘레 on_m 안에 전령이 설 수 있는 곳이 있다
  for (const n of npcs.filter((m) => m.talk)) if (!findTalkSpot(n, npcs, cols, walk, cfg)) err.push(`말 걸 자리 ${n.id}: ${cfg.interact.on_m} m 안에 전령이 설 곳이 없다`);
  return err;
}

// 전령(반지름 player_r)이 중심을 걷는 범위 안에 두고 충돌체와 겹치지 않으면서 npc 에서 on_m 미만인 점. 0.1 m 격자로 찾는다.
export function findTalkSpot(npc, npcs, cols, walk, cfg, step = 0.1) {
  const { on_m } = cfg.interact, pr = cfg.move.player_r, nr = cfg.move.npc_r;
  const others = [...cols, ...npcs.map((m) => ({ shape: 'circle', cx: m.x, cy: m.y, r: nr }))];
  for (let x = Math.max(walk.x[0], npc.x - on_m); x <= Math.min(walk.x[1], npc.x + on_m); x += step) {
    for (let y = Math.max(walk.y[0], npc.y - on_m); y <= Math.min(walk.y[1], npc.y + on_m); y += step) {
      if (Math.hypot(x - npc.x, y - npc.y) >= on_m) continue;
      if (others.every((o) => gapCircleTo({ cx: x, cy: y, r: pr }, o) >= 0)) return { x, y };
    }
  }
  return null;
}

export function checkFormat({ cfg, uiText, placement, dialogue, map }) {
  const err = [];
  for (const [name, d] of Object.entries({ config: cfg, ui_text: uiText, placement, dialogue })) if (d?.version !== 1) err.push(`${name}: version 이 1 이 아니다`);
  for (const [k, keys] of Object.entries(CFG_NUMS)) for (const v of keys) if (!Number.isFinite(cfg?.[k]?.[v])) err.push(`config: ${k}.${v} 가 수가 아니다`);
  if (!cfg?.fonts) err.push('config: fonts 가 없다');
  err.push(...checkQuality(cfg?.quality)); // T16: 품질 단계(logic/quality.js)
  const pl = placement;
  for (const [who, n] of [['player', pl?.player], ...(Array.isArray(pl?.npcs) ? pl.npcs : []).map((m) => [`npc ${m?.id}`, m])]) {
    for (const k of ['x', 'y', 'facing_deg']) if (!Number.isFinite(n?.[k])) err.push(`placement: ${who} 의 ${k} 가 수가 아니다`);
    if (typeof n?.id !== 'string' || typeof n?.model !== 'string') err.push(`placement: ${who} 의 id 나 model 이 글자가 아니다`);
  }
  if (!Array.isArray(pl?.npcs)) err.push('placement: npcs 가 목록이 아니다');
  for (const k of UI_KEYS) if (typeof uiText?.[k] !== 'string' || !uiText[k]) err.push(`ui_text: ${k} 가 없다`);
  if (!map?.walk || !map?.colliders || !map?.cells || !map?.origin_gdd) err.push('manifest: walk, colliders, cells, origin_gdd 가운데 빠진 것이 있다');
  return err;
}

export function checkAll(data) {
  const f = checkFormat(data);
  if (f.length) return f;
  return [...checkDialogue(data.dialogue), ...checkPlacement(data.placement, data.map, data.cfg, data.dialogue)];
}
