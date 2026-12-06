// 브라우저 게임 QA 브리지 — 입력 대본을 고정 스텝으로 재생한다. 규격: harness/references/QA-대본.md 「브라우저 게임」.
// 게임의 src/ 에 복사해 쓴다. 주소에 ?qa=1 이 없으면 아무것도 하지 않는다(배포판에서도 같다).
// 게임 동작을 바꾸는 분기는 만들지 않는다 — 브리지는 루프의 시계만 넘겨받고, 입력은 실제 키·마우스 이벤트로 넣는다.
//
//   import { QA } from './qa-bridge.js';
//   if (QA.active) QA.run({ fps: 60, actions: INPUT_MAP, step, render, state });   // 아니면 평소 루프(requestAnimationFrame)
//
// actions: { 액션 이름: 'KeyW' | ['KeyW', 'ArrowUp'] }  대본은 액션 이름으로만 입력을 넣는다. 브리지는 그 액션의 첫 키를 keydown/keyup 으로 보낸다.
// step(dt): 게임 로직 한 스텝(초, 1/fps 고정).  render(): 한 장 그리기.
// state(): { scene, paused, nodes: { 이름: {...} } }  JSON 으로 바뀌는 값만. 판정식의 n('이름') 이 이 nodes 를 읽는다.
// perf(): (선택) { draw_calls, ... } 숫자 사전 — 성능 대본에서 프레임마다 최댓값을 모은다.
const Q = new URLSearchParams(location.search);
const LABEL = /^[A-Za-z0-9_-]+$/;
export const QA = {
  active: Q.get('qa') === '1',
  async run(h) {
    const errors = [], post = (p, body) => fetch(p, { method: 'POST', body });
    addEventListener('error', e => errors.push(`예외: ${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
    addEventListener('unhandledrejection', e => errors.push('처리 안 된 거부: ' + String(e.reason && e.reason.stack || e.reason).slice(0, 400)));
    let d;
    try { d = await (await fetch('/qa/script')).json(); } catch (e) { await post('/qa/result', JSON.stringify({ ok: false, frames: 0, steps_run: 0, errors: ['대본을 못 받음: ' + e.message], perf: {} })); await post('/qa/done', ''); return; }
    const fps = h.fps || 60, dt = 1 / fps, byFrame = new Map();
    for (const s of d.steps) { if (!byFrame.has(s.frame)) byFrame.set(s.frame, []); byFrame.get(s.frame).push(s); }
    const keyOf = a => { const k = h.actions && h.actions[a]; if (!k) { errors.push(`없는 입력 액션: ${a}`); return null; } return Array.isArray(k) ? k[0] : k; };
    const key = (type, a) => { const code = keyOf(a); if (code) window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true })); };
    const mouse = { x: 0, y: 0 };
    const at = (x, y) => document.elementFromPoint(x, y) || document.body;
    const mev = (type, x, y, extra = {}) => at(x, y).dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : type === 'wheel' ? WheelEvent : MouseEvent)(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: type.endsWith('down') ? 1 : 0, pointerId: 1, isPrimary: true, ...extra }));
    const perfOn = !!d.perf, perfFrom = d.perf_from || 0, perf = {}; let last = 0, win = [], stepsRun = 0; const taps = [];
    const pmax = (k, v) => { if (Number.isFinite(v)) perf[k] = Math.max(perf[k] ?? -Infinity, v); };
    const raf = () => new Promise(r => requestAnimationFrame(r));
    let frame = 0;
    try {
      for (frame = 1; frame <= d.end_frame; frame++) {
        for (const a of taps.splice(0)) key('keyup', a);
        const steps = byFrame.get(frame) || [];
        for (const s of steps) {                                   // 입력은 그 프레임의 로직보다 먼저
          stepsRun++;
          if (s.press !== undefined) key('keydown', s.press);
          if (s.release !== undefined) key('keyup', s.release);
          if (s.tap !== undefined) { key('keydown', s.tap); taps.push(s.tap); }
          if (s.move_mouse) { [mouse.x, mouse.y] = s.move_mouse; mev('pointermove', mouse.x, mouse.y); mev('mousemove', mouse.x, mouse.y); }
          if (s.click) { [mouse.x, mouse.y] = s.click; for (const t of ['pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) mev(t, mouse.x, mouse.y); }
          if (s.wheel !== undefined) { if (s.at) [mouse.x, mouse.y] = s.at; mev('wheel', mouse.x, mouse.y, { deltaY: s.wheel, deltaMode: 0 }); }
        }
        const c0 = performance.now();
        await h.step(dt); h.render();
        const cpu = performance.now() - c0;
        if (perfOn) {                                               // 성능 대본: 실시간(화면 주사율)으로 돈다
          const now = await raf();
          if (frame >= perfFrom) {
            if (last) { const ms = now - last; pmax('frame_ms_max', ms); win.push(ms); perf.frame_ms_sum = (perf.frame_ms_sum || 0) + ms; perf.frames_measured = (perf.frames_measured || 0) + 1; }
            pmax('step_ms_max', cpu);
            let sum = 0, n = 0; for (let i = win.length - 1; i >= 0 && sum < 1000; i--) { sum += win[i]; n++; }
            if (sum >= 1000) perf.fps_min = Math.min(perf.fps_min ?? Infinity, n * 1000 / sum);
            if (performance.memory) pmax('js_heap_mb_max', performance.memory.usedJSHeapSize / 1048576);
            if (h.perf) for (const [k, v] of Object.entries(h.perf() || {})) pmax(k + '_max', v);
          }
          last = now;
        }
        for (const s of steps) {                                   // 덤프·캡처는 그 프레임의 로직·그리기가 끝난 뒤
          if (s.dump !== undefined) {
            if (!LABEL.test(String(s.dump))) { errors.push(`덤프 라벨 오류: ${s.dump}`); continue; }
            const st = h.state() || {};
            await post('/qa/dump?label=' + s.dump, JSON.stringify({ label: s.dump, frame, scene: st.scene ?? null, paused: !!st.paused, nodes: st.nodes || {}, perf: { ...perf } }));
          }
          if (s.shot !== undefined) await post('/qa/shot?label=' + s.shot, '');   // 러너가 화면 전체(캔버스 + DOM)를 찍고 나서 응답한다
        }
      }
    } catch (e) { errors.push('재생 중 예외: ' + String(e && e.stack || e).slice(0, 600)); }
    for (const a of taps.splice(0)) key('keyup', a);
    if (perf.frames_measured) { perf.frame_ms_avg = perf.frame_ms_sum / perf.frames_measured; delete perf.frame_ms_sum; }
    await post('/qa/result', JSON.stringify({ ok: errors.length === 0, frames: Math.min(frame, d.end_frame), steps_run: stepsRun, errors, perf }));
    await post('/qa/done', '');
  },
};
