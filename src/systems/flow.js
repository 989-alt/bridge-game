// 흐름 시스템. 입력을 흐름·대화·말 걸기 로직에 넘기고 ctx.game.screen·lock·flow 를 고친다. TDD 2.3절, 6.2절, 6.3절.
// 노드: interact(target), dialogue(id·line·lineCount), talked(말 걸 수 있는 인물마다), scene(ended).
// ctx.game.flow = { dialogue: {id, line, lineCount, standT, phase} | null, talked, ended, fade, skipHold } — hud·dialogue-view 가 읽는다. standT 는 줄이 선 뒤 초.
// Q 건너뛰기는 길게 누르기다(T15): 여기서 Q 를 누른 시간을 세어(logic/dialogue.js stepSkipHold) 다 찼을 때만 흐름 로직에 skip 을 넘긴다. skipHold 는 진행 0~1.
// 시스템 순서는 data 뒤, player 앞이다. 제목·대화·끝·전환 중에는 이동과 휠을 잠근다(lock).
import { createFlow, stepFlow, fadeOf } from '../logic/flow.js';
import { createSkipHold, stepSkipHold } from '../logic/dialogue.js';

let S = null;

function sync(ctx) {
  const f = S.f, g = ctx.game, d = f.d;
  g.screen = f.screen;
  const locked = f.screen !== 'play' || f.phase !== 'idle';
  Object.assign(g.lock, { move: locked, zoom: locked, faceTo: f.faceTo });
  g.flow = { dialogue: d && { id: d.id, line: d.line, lineCount: d.lineCount, standT: d.t, phase: f.phase }, talked: { ...f.talked }, ended: f.ended, fade: fadeOf(f, ctx.cfg), skipHold: S.p };
}

export default {
  name: 'flow',
  reset(ctx) {
    S = { f: createFlow(ctx.game.npcs), hold: createSkipHold(), p: 0 };
    sync(ctx);
  },
  step(dt, ctx) {
    const inp = ctx.input, q = stepSkipHold(S.hold, dt, { active: S.f.phase === 'show', pressed: inp.pressed('skip'), held: inp.held('skip') }, ctx.cfg.dialogue.skip_hold_s);
    S.hold = q.h; S.p = q.p;
    const input = { ...inp, pressed: (a) => (a === 'skip' ? q.fire : inp.pressed(a)) }; // 흐름 로직의 skip = 길게 누르기가 다 찬 스텝
    const f = stepFlow(S.f, dt, { cfg: ctx.cfg, dialogues: ctx.data.dialogue.dialogues, npcs: ctx.game.npcs, player: ctx.game.player, input });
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
