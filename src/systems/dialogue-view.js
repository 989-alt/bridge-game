// 대화 보이기 시스템. ctx.game.flow 를 컷 화면과 대화 글·끝 화면·검은 막에 반영한다. TDD 2.2절, 2.3절, 6.2절.
// 컷이 화면을 다 덮는 동안(대화와 끝 화면) ctx.game.cover 를 참으로 두어 world 가 장면을 그리지 않게 한다.
// 노드: dialogue(cut·speaker), app(fade). cut 은 컷 화면이 마지막으로 가장 진하게 그린 컷, speaker 는 이름 DOM 에 실제로 적힌 글, fade 는 검은 막 DOM 의 불투명도다.
// 시스템 순서는 hud 뒤(맨 끝)다. 대화가 닫히면(끝 화면 포함) cut 과 speaker 는 null 이다.
import { createCuts, stepCuts, cutView } from '../logic/cuts.js';
import { CLOSING } from '../logic/flow.js';
import { createCutscene } from '../render/cutscene.js';
import { createDialogue, showDialogue } from '../ui/dialogue.js';
import { shown } from '../ui/hud.js';

const CUTS = 'assets/cuts/';
let S = null;

// 지금 떠 있는 줄(dialogue.json 의 줄 객체). 대화가 없으면 null
const lineOf = (ctx) => {
  const d = ctx.game.flow && ctx.game.flow.dialogue;
  return d ? ctx.data.dialogue.dialogues[d.id].lines[d.line - 1] : null;
};

function sync(ctx) {
  const g = ctx.game, c = ctx.cfg.dialogue, f = g.flow, d = f && f.dialogue, line = lineOf(ctx), end = g.screen === 'end';
  g.cover = g.screen === 'dialogue' || end;
  S.view = end ? { a: null, b: S.endCut, mix: 1, growA: 0, growB: c.cut_grow, top: null, dim: true } : { ...cutView(S.cuts, c), dim: false };
  showDialogue(S.ui, {
    name: line ? ctx.data.dialogue.speakers[line.speaker] : null,
    text: line ? line.text : null,
    alpha: d ? Math.min(1, d.standT / c.line_in_s) : 0,
    next: !!d && d.phase === 'show' && d.standT >= c.lock_s,
    hold: f ? f.skipHold || 0 : 0, // Q 길게 누르기의 진행(흐름 시스템이 센다)
    end,
    fade: f ? f.fade : 0,
  });
}

export default {
  name: 'dialogue-view',
  async load(ctx, loader) {
    const pairs = await Promise.all(Object.entries(ctx.data.dialogue.cuts).map(async ([id, file]) => [id, await loader.texture(`${CUTS}${file}.jpg`)]));
    S = { tex: Object.fromEntries(pairs) };
  },
  init(ctx) {
    S.cs = createCutscene(ctx.three.renderer, S.tex);
    S.ui = createDialogue(document.getElementById('ui'), ctx.data.uiText);
    const closing = ctx.data.dialogue.dialogues[CLOSING].lines;
    S.endCut = closing[closing.length - 1].cut; // 끝 화면은 닫는 대화의 마지막 컷을 어둡게 깐다(GDD 8절)
  },
  warm() {
    S.cs.warm();
  },
  reset(ctx) {
    S.cuts = createCuts();
    S.t = 0;
    sync(ctx);
  },
  step(dt, ctx) {
    const line = lineOf(ctx);
    S.cuts = stepCuts(S.cuts, line ? line.cut : null, dt);
    S.t += dt;
    sync(ctx);
  },
  render(ctx) {
    if (ctx.game.cover) S.cs.render(S.view, S.t);
  },
  state(ctx) {
    const u = S.ui;
    return {
      dialogue: { cut: ctx.game.cover ? S.cs.top : null, speaker: shown(u.box) ? u.name.textContent : null },
      app: { fade: Number(u.fade.style.opacity) },
    };
  },
};
