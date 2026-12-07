// 확인용 프레임 표시(T16). 주소에 ?fps=1 이 있을 때만 만든다. UI 그림이 아니라 디버그 글자라 CSS 글자만 쓴다(계약 T16 (C)).
// 화면 왼쪽 위 구석에 작게: fps · 프레임 시간(평균·최대) · CPU(step+render) · GPU(잴 수 있을 때) · 품질 단계.
export function createFpsMeter(root) {
  const el = document.createElement('div');
  el.id = 'fps-meter';
  Object.assign(el.style, {
    position: 'absolute', left: '6px', top: '6px', zIndex: '50', pointerEvents: 'none',
    font: '11px/1.35 ui-monospace, Menlo, Consolas, monospace', color: '#d8e6ef', background: 'rgba(0,0,0,0.55)',
    padding: '3px 6px', borderRadius: '3px', whiteSpace: 'pre',
  });
  root.appendChild(el);
  return { el, set(text) { el.textContent = text; } };
}

// s = { frames, ms, msMax, cpu, gpu(null 이면 못 잼), quality, source }
export const fpsText = (s) => {
  const n = Math.max(1, s.frames), avg = s.ms / n;
  return `${(1000 / avg).toFixed(1)} fps  ${avg.toFixed(1)} ms (최대 ${s.msMax.toFixed(1)})\n`
    + `CPU ${(s.cpu / n).toFixed(1)} ms  GPU ${s.gpu === null ? '-' : s.gpu.toFixed(1) + ' ms'}  ${s.quality}(${s.source})`;
};
