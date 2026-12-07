// 대화 화면 요소(DOM). 아래에서 피어오르는 연기 띠 위의 이름·장식선·대사, 오른쪽 넘김 불씨, 오른쪽 아래 키 안내와 Q 누르기 고리,
// 어두워짐을 맡는 검은 막, 끝 화면의 글. 로직은 모른다. GDD 6.4절, 8절. 승인 시안 시안/bridge-game/ui-시안/ui-A-dialogue-v2.png.
// 글은 ui_text 와 dialogue.json 에서 온다. 그림은 Sol 부품 smoke_band·filigree_line·ember_arrow·hold_ring·ornament_divider·키캡(hud 가 미리 읽는다).
import { el, img, keyText } from './hud.js';

// t: ui_text. 검은 막은 맨 나중에 붙여 모든 화면 요소 위에 놓는다.
export function createDialogue(root, t) {
  const smoke = el('div', { id: 'dlg-smoke', hidden: true }, [img('smoke_band')]);
  const name = el('div', { className: 'name' }), text = el('div', { className: 'line' });
  const box = el('div', { id: 'dlg', hidden: true }, [name, img('filigree_line', 'rule'), text]);
  const next = el('div', { id: 'dlg-next', hidden: true }, [img('ember_arrow')]);
  const keys = {}, skip = el('div', { id: 'dlg-skip', hidden: true }, [keyText(t.skip, keys)]);
  const ring = img('hold_ring', 'hold');
  if (keys.Q) keys.Q.append(ring); // Q 키캡을 둘러싸는 누르기 고리. 진행만큼만 보인다(--hold)
  const end = el('div', { id: 'dlg-end', hidden: true }, [
    el('div', { className: 'head' }, [img('ornament_divider', 'divider'), el('div', { className: 'title', textContent: t.end_title }), img('ornament_divider', 'divider')]),
    el('div', { className: 'restart' }, [keyText(t.end_restart)]),
  ]);
  const fade = el('div', { id: 'dlg-fade' });
  root.append(smoke, box, next, skip, end, fade);
  return { smoke, box, name, text, next, skip, ring, end, fade };
}

// v: { name, text(줄이 없으면 null), alpha(줄의 짙기 0~1), next(넘김 표시), hold(Q 누르기 진행 0~1), end(끝 화면), fade(검은 막 0~1) }
export function showDialogue(u, v) {
  const on = v.name != null;
  u.box.hidden = !on; u.skip.hidden = !on; u.smoke.hidden = !on;
  u.name.textContent = on ? v.name : '';
  u.text.textContent = on ? v.text : '';
  u.text.style.opacity = String(v.alpha);
  u.text.style.setProperty('--rise', String(1 - v.alpha)); // 줄이 뜨는 0.2초 동안 아래에서 올라온다. 거리는 hud.css #ui 의 --line-rise
  u.next.hidden = !(on && v.next);
  u.ring.style.setProperty('--hold', String(v.hold || 0));
  u.ring.classList.toggle('on', (v.hold || 0) > 0);
  u.end.hidden = !v.end;
  u.fade.style.opacity = String(v.fade);
}
