// 화면 흐름(순수). loading → title → play ⇄ dialogue → end. 전환 시간은 전부 dt 로만 센다. TDD 6.3절 시간표, GDD 6.3~6.6절.
// 단계(phase): loading·title·idle(걷기)·turn(몸 돌림)·out(어두워짐)·in(밝아짐)·show(줄이 떠 있음)·end.
// 입력은 ctx.input 꼴({anyPressed, pressed(액션), clicks, latch()})이다. 전환 중(turn·out·in)의 입력은 전부 버리고,
// 그 사이에 누른 키는 걸쇠로 막아 전환이 끝난 뒤에 뒤늦게 먹지 않게 한다.
import { pickTarget } from './interact.js';
import { openDialogue, stepDialogue } from './dialogue.js';

const EPS = 1e-6;
export const CLOSING = 'closing';
const DEG = 180 / Math.PI;
const TIMED = { turn: (c) => c.interact.turn_s, out: (c) => c.dialogue.fade_out_s, in: (c) => c.dialogue.fade_in_s };

// npcs: [{id, talk}]. talked 는 말 걸 수 있는 인물마다 거짓으로 시작한다.
export function createFlow(npcs, screen = 'title') {
  return {
    screen, phase: screen, t: 0, cd: Infinity, target: null, who: null, kind: null, d: null, next: null,
    talked: Object.fromEntries(npcs.filter((n) => n.talk).map((n) => [n.id, false])), ended: false, faceTo: null, restart: false,
  };
}

// 불러오기가 끝났다. 그 전에 눌린 키는 이미 버려졌다.
export const finishLoading = (f) => (f.screen === 'loading' ? { ...f, screen: 'title', phase: 'title' } : f);

// 검은 막의 짙기 0~1
export function fadeOf(f, cfg) {
  if (f.phase === 'out') return Math.min(1, f.t / cfg.dialogue.fade_out_s);
  if (f.phase === 'in') return Math.max(0, 1 - f.t / cfg.dialogue.fade_in_s);
  return 0;
}

// 전환 한 토막이 끝났을 때(남은 시간은 g.t 로 넘어간다)
function finish(g, dlgs) {
  if (g.phase === 'turn') return { ...g, phase: 'out' };
  if (g.phase === 'out') {
    const n = g.next;
    if (n.to === 'dialogue') return { ...g, screen: 'dialogue', phase: 'in', d: openDialogue(n.id, dlgs[n.id].lines.length), kind: n.kind, who: n.who, next: null };
    if (n.to === 'end') return { ...g, screen: 'end', phase: 'end', t: 0, d: null, kind: null, who: null, next: null, ended: true };
    return { ...g, screen: 'play', phase: 'in', d: null, kind: null, who: null, next: null, faceTo: null };
  }
  // in: 밝아짐이 끝났다. 줄의 잠금과 다시 말 걸기의 0.5초는 여기서부터 센다
  return g.screen === 'dialogue' ? { ...g, phase: 'show', d: { ...g.d, t: g.t }, t: 0 } : { ...g, phase: 'idle', cd: g.t, t: 0 };
}

function runTimer(f, dt, cfg, dlgs) {
  let g = { ...f, t: f.t + dt };
  for (;;) {
    const dur = TIMED[g.phase] && TIMED[g.phase](cfg);
    if (dur === undefined || g.t < dur - EPS) return g;
    g = finish({ ...g, t: Math.max(0, g.t - dur) }, dlgs);
  }
}

function stepPlay(f, dt, { cfg, npcs, player, input }) {
  const g = { ...f, cd: f.cd + dt };
  if (!(input.pressed('interact') && g.target && g.cd >= cfg.interact.cooldown_s - EPS)) return g;
  const npc = npcs.find((n) => n.id === g.target), kind = g.talked[npc.id] ? 'again' : 'talk';
  const next = { to: 'dialogue', id: kind === 'again' ? npc.talkAgain : npc.talk, kind, who: npc.id };
  return { ...g, phase: 'turn', t: 0, next, faceTo: Math.atan2(npc.y - player.y, npc.x - player.x) * DEG };
}

function stepShow(f, dt, { cfg, input }) {
  const r = stepDialogue(f.d, dt, cfg.dialogue.lock_s, { advance: input.pressed('advance') || input.clicks > 0, skip: input.pressed('skip') });
  if (!r.closed) return { ...f, d: r.d };
  // 닫혔다. 본 것으로 치는 것은 처음 대화뿐이고, 둘 다 봤으면 닫는 대화, 닫는 대화가 닫히면 end 다.
  const talked = f.kind === 'talk' ? { ...f.talked, [f.who]: true } : f.talked;
  const to = f.kind === CLOSING ? 'end' : f.kind === 'talk' && Object.values(talked).every(Boolean) ? 'dialogue' : 'play';
  const next = to === 'dialogue' ? { to, id: CLOSING, kind: CLOSING, who: null } : { to };
  return { ...f, d: r.d, talked, phase: 'out', t: 0, next };
}

// env: { cfg: config, dialogues: dialogue.json 의 dialogues, npcs: [{id, x, y, talk, talkAgain}], player: {x, y}, input }
export function stepFlow(f, dt, env) {
  if (f.screen === 'loading') return f; // 불러오는 동안의 입력은 버린다
  const { input: inp } = env;
  const pick = (prev, screen) => (screen === 'play' ? pickTarget(prev, env.player, env.npcs, env.cfg.interact) : null);
  let g = { ...f, target: pick(f.target, f.screen), restart: false };
  if (g.phase === 'title') {
    if (!inp.anyPressed) return g;
    inp.latch(); // 시작에 쓴 키는 뗄 때까지 다른 액션으로 치지 않는다
    return { ...g, screen: 'play', phase: 'idle', target: pick(null, 'play') };
  }
  if (g.phase === 'end') return inp.pressed('restart') ? { ...g, restart: true } : g;
  if (TIMED[g.phase]) { inp.latch(); g = runTimer(g, dt, env.cfg, env.dialogues); }
  else if (g.phase === 'idle') g = stepPlay(g, dt, env);
  else if (g.phase === 'show') g = stepShow(g, dt, env);
  return g.screen === f.screen ? g : { ...g, target: pick(null, g.screen) };
}
