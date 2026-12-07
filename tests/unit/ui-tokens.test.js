// UI 의 크기·색·움직임 숫자는 hud.css 의 #ui 한 곳에만 있다(T15 계약, 수정 1회차). 규칙 쪽에 calc(<숫자> * var(--px))·색·em·초가 다시 생기면 잡는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../../src/ui/${f}`, import.meta.url), 'utf8');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
// #ui { ... } 변수 정의 블록을 뺀 나머지 규칙
const rules = (s) => noComments(s).replace(/(^|\n)#ui\s*\{[\s\S]*?\n\}/, '');
const BAD = [
  [/calc\(\s*-?[\d.]+\s*\*\s*var\(--px\)\)/, '안쪽 화소 크기'],
  [/#[0-9a-fA-F]{3,8}\b(?![^(]*\bturn\))/, '색'],
  [/rgba?\(/, '색'],
  [/\b\d*\.?\d+(em|s)\b/, 'em·초'],
  [/\b(?!100%|50%)\d+%/, '퍼센트 크기'],
];

test('UI 값: hud.css·dialogue.css 규칙에 직접 적은 크기·색·움직임 숫자가 없다(#ui 변수만 쓴다)', () => {
  for (const f of ['hud.css', 'dialogue.css']) {
    const lines = rules(read(f)).split('\n').filter((l) => !/mask-image: conic-gradient\(#000/.test(l)); // 가림막의 #000 은 보이는 색이 아니라 가림 정도
    for (const [re, what] of BAD) {
      const hit = lines.find((l) => re.test(l));
      assert.equal(hit, undefined, `${f}: ${what} — ${hit}`);
    }
  }
});

test('UI 값: dialogue.js 는 줄이 올라오는 거리를 숫자로 쓰지 않고 비율(--rise)만 쓴다', () => {
  const s = read('dialogue.js');
  assert.match(s, /setProperty\('--rise'/);
  assert.doesNotMatch(s, /translateY\(/);
});
