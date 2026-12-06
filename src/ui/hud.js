// 화면 요소(DOM). 만들고, 켜고 끄고, 자리를 쓴다. 로직은 모른다. 글은 ui_text 에서, 그림은 assets/ui 에서 온다. GDD 8절, TDD 2.2절.
export const UI_IMAGES = ['title', 'plate', 'bubble', 'ornament'].map((n) => `assets/ui/${n}.png`);

const el = (tag, props = {}, kids = []) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const img = (name, alt = '') => el('img', { src: `assets/ui/${name}.png`, alt, draggable: false });

// 실제로 화면에 그려지는가(붙어 있고 display:none 이 아닌 것). 노드 값은 이것을 읽는다.
export const shown = (e) => !!e && e.isConnected && e.getClientRects().length > 0;

// 불러오기 화면. 글은 아직 못 읽었을 수 있어 나중에 채운다(boot 는 데이터를 읽기 전이다).
export function createLoading(root) {
  const label = el('div'), pct = el('div', { textContent: '0%' }), e = el('div', { id: 'hud-loading' }, [label, pct]);
  root.append(e);
  return { setText: (t) => { label.textContent = t; }, setPct: (p) => { pct.textContent = `${Math.floor(p)}%`; }, hide: () => { e.hidden = true; } };
}

// goalKeys: 목표 줄의 화면 글 키(위에서 아래로)
export function createHud(root, t, goalKeys) {
  const title = el('div', { id: 'hud-title', hidden: true }, [img('title', t.title), el('div', { className: 'tagline', textContent: t.tagline }), el('div', { className: 'press', textContent: t.press_any })]);
  const hintMove = el('div', { id: 'hint-move', className: 'plate', hidden: true, textContent: t.hint_move });
  const hintMore = el('div', { id: 'hint-more', className: 'plate', hidden: true, textContent: t.hint_more });
  const marker = el('div', { id: 'marker', className: 'plate', hidden: true }, [img('bubble'), el('span', { textContent: t.talk_marker })]);
  const rows = goalKeys.map((k) => el('li', {}, [img('ornament'), el('span', { textContent: t[k] })]));
  const goals = el('ul', { id: 'hud-goals', hidden: true }, rows);
  root.append(title, hintMove, hintMore, marker, goals);
  return { title, hintMove, hintMore, marker, goals, rows };
}

// 말 걸기 표시를 (sx, sy) 화소 자리에 둔다. 위치는 안쪽 해상도 기준이라 --px 곱으로 쓴다.
export function placeMarker(e, sx, sy) {
  e.style.left = `calc(${sx} * var(--px))`;
  e.style.top = `calc(${sy} * var(--px))`;
}
