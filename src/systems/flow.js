// 흐름 시스템. 입력을 흐름·대화·말 걸기 로직에 넘기고 ctx.game.screen·lock·flow 를 고친다. TDD 2.3절, 6.2절, 6.3절.
// 노드: interact(target), dialogue(id·line·lineCount), talked(말 걸 수 있는 인물마다), scene(ended).
// ctx.game.flow = { dialogue: {id, line, lineCount, standT, phase} | null, talked, ended, fade } — hud·dialogue-view 가 읽는다. standT 는 줄이 선 뒤 초.
// 시스템 순서는 data 뒤, player 앞이다. 제목·대화·끝·전환 중에는 이동과 휠을 잠근다(lock).
import { createFlow, stepFlow, fadeOf } from '../logic/flow.js';

let S = null;

function sync(ctx) {
  const f = S.f, g = ctx.game, d = f.d;
  g.screen = f.screen;
  const locked = f.screen !== 'play' || f.phase !== 'idle';
  Object.assign(g.lock, { move: locked, zoom: locked, faceTo: f.faceTo });
  g.flow = { dialogue: d && { id: d.id, line: d.line, lineCount: d.lineCount, standT: d.t, phase: f.phase }, talked: { ...f.talked }, ended: f.ended, fade: fadeOf(f, ctx.cfg) };
}

export default {
  name: 'flow',
  reset(ctx) {
    S = { f: createFlow(ctx.game.npcs) };
    sync(ctx);
  },
  step(dt, ctx) {
    const f = stepFlow(S.f, dt, { cfg: ctx.cfg, dialogues: ctx.data.dialogue.dialogues, npcs: ctx.game.npcs, player: ctx.game.player, input: ctx.input });
    if (f.restart) { ctx.resetAll(); return; } // 끝에서 R: 모든 시스템이 처음 값으로 돌아가 제목이 된다
    S.f = f;
    sync(ctx);
  },
  state() {
    const f = S.f, d = f.d;
    return {
      interact: { target: f.target },
      dialogue: { id: d ? d.id : null, line: d ? d.line : 0, lineCount: d ? d.lineCount : 0 },
      talked: { ...f.talked },
      scene: { ended: f.ended },
    };
  },
};
