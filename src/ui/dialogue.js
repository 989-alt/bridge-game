// 대화 화면 요소(DOM). 아래 띠의 이름과 대사, 넘김 장식, "Q 건너뛰기", 어두워짐을 맡는 검은 막, 끝 화면의 글 두 줄. 로직은 모른다. GDD 6.4절, 8절.
// 글은 ui_text 와 dialogue.json 에서 온다. 장식 그림은 assets/ui/ornament.png(hud 가 미리 읽는다).
const el = (tag, props = {}, kids = []) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

// t: ui_text. 검은 막은 맨 나중에 붙여 모든 화면 요소 위에 놓는다.
export function createDialogue(root, t) {
  const name = el('div', { className: 'name' }), text = el('span'), next = el('img', { src: 'assets/ui/ornament.png', alt: '', draggable: false });
  const line = el('div', { className: 'line' }, [text, next]);
  const box = el('div', { id: 'dlg', hidden: true }, [name, line]);
  const skip = el('div', { id: 'dlg-skip', hidden: true, textContent: t.skip });
  const end = el('div', { id: 'dlg-end', hidden: true }, [el('div', { className: 'title', textContent: t.end_title }), el('div', { className: 'restart', textContent: t.end_restart })]);
  const fade = el('div', { id: 'dlg-fade' });
  root.append(box, skip, end, fade);
  return { box, name, text, line, next, skip, end, fade };
}

// v: { name, text(줄이 없으면 null), alpha(줄의 짙기 0~1), next(넘김 장식), end(끝 화면), fade(검은 막 0~1) }
export function showDialogue(u, v) {
  const on = v.name != null;
  u.box.hidden = !on; u.skip.hidden = !on;
  u.name.textContent = on ? v.name : '';
  u.text.textContent = on ? v.text : '';
  u.line.style.opacity = String(v.alpha);
  u.next.style.visibility = v.next ? 'visible' : 'hidden';
  u.end.hidden = !v.end;
  u.fade.style.opacity = String(v.fade);
}
