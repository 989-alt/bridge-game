// 핵. 오류를 세고, 시스템을 목록 순서대로 불러와 돌리고, 루프를 재생 도구(?qa=1)나 화면 주사율에 맡기고, 노드를 모아 내놓는다. TDD 2.3절.
//   boot({ systems: [input, data, ...] })
// 시스템은 name 과 boot·loading·load·init·warm·reset·step·render·frame·state·perf 가운데 필요한 것만 가진 객체다.
// frame(ctx, info)(T16): 화면 주사율 루프에서만, 그리기가 끝난 뒤 프레임마다 부른다. info = { ms: 실제 프레임 간격, cpuMs: step+render 에 든 시간, steps, dropped }.
//   품질 자동 측정과 ?fps=1 표시가 쓴다. 재생 도구(?qa=1)에서는 부르지 않는다(고정 스텝이라 실제 시간이 아니다).
// loader: json·bin·image·texture·glb(url) → 약속. 끝난 개수와 전체 개수를 세어 진행률을 낸다. 받지 못하면 오류로 세고 실패를 던진다.
import { REVISION, TextureLoader } from 'three';
import { QA } from './qa-bridge.js';
import { INPUT_MAP } from './logic/input.js';
import { mergeNodes } from './logic/nodes.js';
import { planSteps } from './logic/substep.js';

// 실제 간격 dt 는 자르지 않고 config.loop 대로 하위 스텝 여러 번으로 나눠 돌린다(T16, logic/substep.js). 예전의 dt 상한 0.05 는 20 fps 아래에서 게임 시간을 늦췄다.
// config 를 읽지 않는 단계 쪽(데이터 시스템이 없는 dev_01)만 예전 그대로 0.05 초에서 자른 한 스텝이다(TDD 2.3절 4번).
const NO_CFG_LOOP = { sub_dt: 0.05, max_sub: 1, eps: 0 };

function makeLoader(onRatio) {
  let total = 0, done = 0;
  const get = async (url, as) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r[as]();
  };
  const track = (kind, url, run) => {
    total++;
    return run().then(
      (v) => { done++; onRatio(done / total); return v; },
      (e) => {
        loader.failed = true;
        const err = new Error(`불러오기 실패(${kind}) ${url}: ${e && e.message ? e.message : e}`);
        err.counted = true;
        console.error(err.message);
        throw err;
      },
    );
  };
  const loader = {
    failed: false,
    json: (url) => track('json', url, () => get(url, 'json')),
    bin: (url) => track('bin', url, () => get(url, 'arrayBuffer')),
    image: (url) => track('image', url, async () => { const img = new Image(); img.src = url; await img.decode(); return img; }),
    texture: (url) => track('texture', url, () => new TextureLoader().loadAsync(url)),
    glb: (url) => track('glb', url, async () => {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      return new GLTFLoader().loadAsync(url);
    }),
  };
  return loader;
}

export function boot({ systems }) {
  // 1. 오류를 센다. console.error 는 세고 나서 원래대로 찍는다.
  let errors = 0, loadMs = null, ready = false;
  const printError = console.error.bind(console);
  console.error = (...args) => { errors++; printError(...args); };
  addEventListener('error', () => { errors++; });
  addEventListener('unhandledrejection', () => { errors++; });

  const hasFlow = systems.some((s) => s.name === 'flow');
  const ctx = { game: { screen: 'loading' } };
  const call = (hook, ...args) => { for (const s of systems) if (s[hook]) s[hook](...args); };
  ctx.resetAll = () => {
    // 핵이 쓰는 기본값. 흐름 시스템이 있으면 제목에서, 없으면 걷는 화면에서 시작한다(TDD 2.3절 7번).
    Object.assign(ctx.game, { screen: hasFlow ? 'title' : 'play', lock: { move: false, zoom: false, faceTo: null }, cover: false });
    call('reset', ctx);
  };

  // 2. 진행률은 (끝난 시스템 수 + 지금 시스템의 끝난 비율) / 시스템 수. 뒤로 가지 않는다.
  let pct = 0;
  const progress = (p) => { if (p > pct) { pct = p; call('loading', ctx, pct); } };

  async function start() {
    try {
      call('boot', ctx);
      for (const [i, s] of systems.entries()) {
        const loader = makeLoader((r) => progress((100 * (i + Math.min(1, r))) / systems.length));
        if (s.load) await s.load(ctx, loader);
        if (loader.failed) throw Object.assign(new Error(`${s.name}: 불러오기 실패`), { counted: true });
        progress((100 * (i + 1)) / systems.length);
      }
      // 3. 한 번씩. 걸린 시간은 주소를 연 때부터 잰다.
      call('init', ctx);
      call('warm', ctx);
      ctx.resetAll();
      loadMs = performance.now();
      ready = true;
    } catch (e) {
      // 6. 실패해도 루프는 시작한다. 화면 값은 loading 에 머문다.
      if (!(e && e.counted)) console.error('시작 실패:', e);
      ctx.game.screen = 'loading';
    }
    loop();
  }

  // 한 프레임의 로직: dt 를 하위 스텝 n 개(크기 h)로 나눠 시스템 step 을 n 번 부른다. dt ≤ sub_dt(재생 도구의 1/60 포함)면 예전처럼 한 번이다.
  // 첫 프레임 dt = 0 은 예전처럼 step(0) 을 한 번 부른다.
  // 하위 스텝 하나의 CPU 시간은 이동 평균(stepCost)으로 재어 planSteps 에 넘긴다 — 로직이 프레임 예산(loop.budget_ms)을 넘으면 하위 스텝 수를 줄인다.
  let stepCost = 0;
  const step = (dt) => {
    if (!ready) return null;
    const p = planSteps(dt, ctx.cfg?.loop ?? NO_CFG_LOOP, stepCost);
    if (p.n === 0) { call('step', 0, ctx); return p; }
    const t0 = performance.now();
    for (let i = 0; i < p.n; i++) call('step', p.h, ctx);
    const per = (performance.now() - t0) / p.n;
    stepCost = stepCost ? stepCost * 0.8 + per * 0.2 : per;
    return p;
  };
  const render = () => { if (ready) call('render', ctx); };
  ctx.loopFns = { step, render }; // 측정용(?fps=1 의 window.__bridge 가 그리기만 따로 돌려 잰다)
  // 5. 노드는 핵의 app 노드 위에 시스템들의 state 를 목록 순서대로 깊게 합친 것이다.
  const state = () => ({
    scene: ctx.game.screen,
    paused: false,
    nodes: mergeNodes([
      { app: { screen: ctx.game.screen, errors, loadMs, three: REVISION, systems: systems.map((s) => s.name) } },
      ...(ready ? systems.map((s) => s.state && s.state(ctx)) : []),
    ]),
  });
  const perf = () => (ready ? Object.assign({}, ...systems.map((s) => s.perf && s.perf(ctx))) : {});

  // 4. ?qa=1 이면 재생 도구가 고정 스텝으로 돌린다. 아니면 화면 주사율로 돈다.
  function loop() {
    if (QA.active) {
      QA.run({ fps: 60, actions: INPUT_MAP, step, render, state, perf });
      return;
    }
    let last;
    const frame = (now) => {
      requestAnimationFrame(frame);
      const ms = last === undefined ? 0 : now - last;
      last = now;
      const c0 = performance.now();
      const p = step(ms / 1000);
      render();
      if (ready) call('frame', ctx, { ms, cpuMs: performance.now() - c0, steps: p ? p.n : 0, dropped: p ? p.dropped : 0 });
    };
    requestAnimationFrame(frame);
  }

  start();
  return ctx;
}
