// 화면 요소 시스템. 흐름·전령·카메라 상태를 DOM 에 반영한다. 불러오기 화면은 boot 에서 뜨고 init 에서 걷힌다. TDD 2.2절, 2.3절, 6.2절.
// 노드: hint(move·more), interact(marker), hud(title·goals). 값은 정한 값이 아니라 DOM 이 실제로 그려지는지·끝낸 줄 표시(.done)가 붙었는지를 읽는다.
// 시스템 순서는 actors 뒤다(이 스텝의 전령·카메라 값을 읽는다). 말 걸기 대상은 흐름 시스템의 것과 같은 규칙(pickTarget)으로 따로 센다 — 흐름이 ctx.game 에 내놓지 않는다.
import { pickTarget } from '../logic/interact.js';
import { GOALS, createHint, stepHint, hintOf, goalsDim, markerSpot, fontsToLoad } from '../logic/hud.js';
import { UI_IMAGES, createLoading, createHud, placeMarker, shown } from '../ui/hud.js';

const CHARS = 'assets/chars/';
let S = null;

function sync(ctx) {
  const g = ctx.game, h = S.h, play = g.screen === 'play', hint = hintOf(S.hint, ctx.cfg.hint.more_s);
  h.title.hidden = g.screen !== 'title';
  h.hintMove.hidden = !(play && hint.move);
  h.hintMore.hidden = !(play && hint.more);
  h.goals.hidden = !play;
  goalsDim(g.flow ? g.flow.talked : {}).forEach((done, i) => h.rows[i].classList.toggle('done', done)); // 끝낸 줄: 황동 고리 대신 봉랍
  const npc = play && !g.lock.move && S.target && g.npcs.find((n) => n.id === S.target);
  if (npc) { const p = markerSpot(npc, S.height[npc.model], g.view, ctx.cfg.view, ctx.data.map); placeMarker(h.marker, p.sx, p.sy); }
  h.marker.hidden = !npc;
}

export default {
  name: 'hud',
  boot() {
    const root = document.getElementById('ui');
    S = { root, loading: createLoading(root), height: {} };
    // 데이터 시스템이 읽기 전이라 글만 따로 한 번 더 받는다. 못 받으면 글자 없이 백분율만 뜬다(그 실패는 데이터 시스템이 센다).
    fetch('data/ui_text.json').then((r) => r.json()).then((t) => S.loading.setText(t.loading)).catch(() => {});
  },
  loading(ctx, pct) { S.loading.setPct(pct); },
  async load(ctx, loader) {
    await Promise.all(UI_IMAGES.map((u) => loader.image(u)));
    // 말 걸 수 있는 인물의 키(말 걸기 표시가 머리 위에 서는 높이)
    const models = [...new Set(ctx.data.placement.npcs.filter((n) => n.talk).map((n) => n.model))];
    await Promise.all(models.map(async (m) => { S.height[m] = (await loader.json(`${CHARS}${m}/char.json`)).height_m; }));
    // 글꼴(T15): 가족마다 굵기별 woff2(config.fonts). 제목이 뜨기 전에 다 읽어 둔다. 이름(bridge-serif·bridge-sans)은 hud.css 의 --serif·--sans 맨 앞에 있다.
    // 못 읽으면 그 뒤의 시스템 명조·고딕으로 그린다(실패는 오류로 남긴다).
    const faces = fontsToLoad(ctx.cfg.fonts).flatMap(({ family, url }) => [].concat(url).map((f) => ({ family, ...(typeof f === 'string' ? { url: f } : f) })));
    await Promise.all(faces.map(async ({ family, url, weight }) => {
      try { document.fonts.add(await new FontFace(family, `url(${url})`, { weight: String(weight ?? 'normal') }).load()); } catch (e) { console.error(`글꼴 불러오기 실패 ${url}: ${e.message}`); }
    }));
  },
  init(ctx) {
    S.loading.hide();
    S.h = createHud(S.root, ctx.data.uiText, GOALS.map(([key]) => key));
  },
  reset(ctx) {
    S.hint = createHint();
    S.target = null;
    sync(ctx);
  },
  step(dt, ctx) {
    const g = ctx.game, play = g.screen === 'play';
    S.hint = stepHint(S.hint, dt, { play, moving: g.player.moving });
    S.target = play ? pickTarget(S.target, g.player, g.npcs, ctx.cfg.interact) : null;
    sync(ctx);
  },
  state() {
    const h = S.h;
    return {
      hint: { move: shown(h.hintMove), more: shown(h.hintMore) },
      interact: { marker: shown(h.marker) },
      hud: { title: shown(h.title), goals: h.rows.map((r) => r.classList.contains('done')) },
    };
  },
};
