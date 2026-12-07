// 화면 요소(DOM). 만들고, 켜고 끄고, 자리를 쓴다. 로직은 모른다. 글은 ui_text 에서, 그림은 assets/ui 에서 온다. GDD 8절, TDD 2.2절.
// 그림은 전부 Sol 부품이다(T15, 에셋목록 UI 줄): 목표 패널 틀·탭, 봉랍·황동 고리, 키캡 두 가지, 연기 깔개 두 가지, 장식선 두 가지, 불씨 화살촉, 누르기 고리.
// CSS 도형·그라데이션으로 그림을 대신하지 않는다. plate.png·bubble.png·ornament.png 는 이번 판부터 쓰지 않는다(지우지 않고 둔다).
export const UI_IMAGES = ['title', 'objective_frame', 'objective_tab', 'wax_seal', 'brass_ring', 'keycap', 'keycap_wide', 'smoke_patch', 'smoke_band',
  'filigree_line', 'ornament_divider', 'ember_arrow', 'hold_ring'].map((n) => `assets/ui/${n}.png`);

export const el = (tag, props = {}, kids = []) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
export const img = (name, className = '', alt = '') => el('img', { src: `assets/ui/${name}.png`, alt, draggable: false, className });

// 실제로 화면에 그려지는가(붙어 있고 display:none 이 아닌 것). 노드 값은 이것을 읽는다.
export const shown = (e) => !!e && e.isConnected && e.getClientRects().length > 0;

// ui_text 의 "[E] 말 걸기" 꼴을 키캡과 글로 나눈다. 한 글자 키는 정사각 키캡(keycap), 두 글자 이상(Space, Shift)은 가로로 긴 키캡(keycap_wide)이다.
// keyEls 에 키 이름별 키캡 요소를 모은다(Q 의 누르기 고리를 얹을 자리를 찾는 데 쓴다).
export function keyText(s, keyEls = {}) {
  const kids = [];
  String(s).split(/\[([^\]]+)\]/).forEach((p, i) => {
    if (i % 2) { kids.push((keyEls[p] = el('kbd', { className: p.length > 1 ? 'key wide' : 'key', textContent: p }))); return; }
    // 키 사이의 글. " · " 는 묶음 사이의 가름표라 따로 떼어 간격을 둔다
    p.split(/\s·\s/).forEach((q, j) => {
      if (j) kids.push(el('span', { className: 'sep', textContent: '·' }));
      if (q.trim()) kids.push(el('span', { className: 'label', textContent: q.trim() }));
    });
  });
  return el('div', { className: 'keys' }, kids);
}

// 불러오기 화면. 글은 아직 못 읽었을 수 있어 나중에 채운다(boot 는 데이터를 읽기 전이다).
export function createLoading(root) {
  const label = el('div'), pct = el('div', { textContent: '0%' }), e = el('div', { id: 'hud-loading' }, [label, pct]);
  root.append(e);
  return { setText: (t) => { label.textContent = t; }, setPct: (p) => { pct.textContent = `${Math.floor(p)}%`; }, hide: () => { e.hidden = true; } };
}

// goalKeys: 목표 줄의 화면 글 키(위에서 아래로)
export function createHud(root, t, goalKeys) {
  // 제목: 위아래 장식선 사이에 제목 그림과 표지 문구. 화면 위쪽 협곡에 두어 전령과 화로를 피한다
  const title = el('div', { id: 'hud-title', hidden: true }, [
    el('div', { className: 'head' }, [img('smoke_patch', 'smoke'), img('ornament_divider', 'divider'), img('title', 'logo', t.title), el('div', { className: 'tagline', textContent: t.tagline }), img('ornament_divider', 'divider')]),
    el('div', { className: 'press' }, [img('smoke_patch', 'smoke'), el('span', { textContent: t.press_any })]),
  ]);
  // 조작 안내와 말 걸기 표시: 연기 깔개 위에 키캡과 글
  const hint = (id, s) => el('div', { id, className: 'hint', hidden: true }, [img('smoke_patch', 'smoke'), keyText(s)]);
  const hintMove = hint('hint-move', t.hint_move), hintMore = hint('hint-more', t.hint_more);
  const marker = el('div', { id: 'marker', hidden: true }, [img('smoke_patch', 'smoke'), keyText(t.talk_marker)]);
  // 목표 패널: 9조각 틀(늘어남) 위에 머리 탭(늘지 않음)과 머리글 "목표". 줄머리는 남은 줄 = 황동 고리, 끝낸 줄 = 봉랍(.done 이 바꾼다)
  const rows = goalKeys.map((k) => el('li', {}, [el('span', { className: 'mark' }, [img('brass_ring', 'todo'), img('wax_seal', 'seal')]), el('span', { textContent: t[k] })]));
  const goals = el('div', { id: 'hud-goals', hidden: true }, [el('div', { className: 'tab' }, [img('objective_tab'), el('span', { textContent: t.goal_head })]), el('ul', {}, rows)]);
  root.append(title, hintMove, hintMore, marker, goals);
  return { title, hintMove, hintMore, marker, goals, rows };
}

// 말 걸기 표시를 (sx, sy) 화소 자리에 둔다. 위치는 안쪽 해상도 기준이라 --px 곱으로 쓴다.
export function placeMarker(e, sx, sy) {
  e.style.left = `calc(${sx} * var(--px))`;
  e.style.top = `calc(${sy} * var(--px))`;
}
