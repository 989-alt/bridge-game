// 확인용 프레임 표시(T16). 주소에 ?fps=1 이 있을 때만 만든다. UI 그림이 아니라 디버그 글자라 CSS 글자만 쓴다(계약 T16 (C)).
// 화면 왼쪽 위 구석에 작게: fps · 프레임 시간(평균·최대) · CPU(step+render) · GPU(잴 수 있을 때) · 품질 단계.
// 색·글자 크기·여백·자리는 config.debug.fps_style 에서 받는다(수정 1회차): { inset_px, font_px, line, pad_px: [위아래, 좌우], radius_px, color, bg, z }.
export function createFpsMeter(root, s) {
  const el = document.createElement('div');
  el.id = 'fps-meter';
  Object.assign(el.style, {
    position: 'absolute', left: `${s.inset_px}px`, top: `${s.inset_px}px`, zIndex: String(s.z), pointerEvents: 'none',
    font: `${s.font_px}px/${s.line} ui-monospace, Menlo, Consolas, monospace`, color: s.color, background: s.bg,
    padding: `${s.pad_px[0]}px ${s.pad_px[1]}px`, borderRadius: `${s.radius_px}px`, whiteSpace: 'pre',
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
