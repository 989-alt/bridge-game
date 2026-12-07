import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkAll, checkDialogue, walkGdd } from '../../src/logic/data-check.js';

const root = new URL('../../', import.meta.url);
const R = (p) => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
export const load = () => ({ cfg: R('data/config.json'), dialogue: R('data/dialogue.json'), placement: R('data/placement.json'), uiText: R('data/ui_text.json'), map: R('assets/map/manifest.json') });

// 대사.md 의 표 줄: | 대화 id | 순서 | 말하는 이 | 대사 | 컷 id | 비고 |
function readDialogueMd() {
  const md = fs.readFileSync(new URL('../docs/bridge-game/대사.md', root), 'utf8');
  const rows = [];
  for (const line of md.split('\n')) {
    const c = line.trim().replace(/^\||\|$/g, '').split('|').map((s) => s.trim());
    if (c.length === 6 && /^\d+$/.test(c[1])) rows.push({ id: c[0], n: Number(c[1]), who: c[2], text: c[3], cut: c[4] });
  }
  return rows;
}

test('dialogue.json 은 대사.md 의 22줄과 글자, 말하는 이, 컷이 줄마다 같다', () => {
  const rows = readDialogueMd(), d = R('data/dialogue.json');
  assert.equal(rows.length, 22);
  const byName = Object.fromEntries(Object.entries(d.speakers).map(([k, v]) => [v, k]));
  let seen = 0;
  for (const r of rows) {
    const line = d.dialogues[r.id]?.lines[r.n - 1];
    assert.ok(line, `${r.id} ${r.n}번째 줄이 없다`);
    assert.equal(line.text, r.text, `${r.id} ${r.n} 글자`);
    assert.equal(line.speaker, byName[r.who], `${r.id} ${r.n} 말하는 이`);
    assert.equal(line.cut, r.cut, `${r.id} ${r.n} 컷`);
    seen++;
  }
  assert.equal(seen, Object.values(d.dialogues).reduce((n, x) => n + x.lines.length, 0), 'dialogue.json 에 대사.md 에 없는 줄이 있다');
  assert.deepEqual(Object.keys(d.dialogues), ['talk_escort', 'talk_guard', 'talk_escort_again', 'talk_guard_again', 'closing']);
});

test('manifest 의 걷는 범위에 origin_gdd 를 더하면 x 11~109, y -3.7~3.7 이다(걷는 범위)', () => {
  const { map } = load(), w = walkGdd(map);
  assert.deepEqual(w.x.map((v) => +v.toFixed(6)), [11, 109]);
  assert.deepEqual(w.y.map((v) => +v.toFixed(6)), [-3.7, 3.7]);
});

test('실제 데이터 네 개와 manifest 에는 검사 오류가 없다. NPC 14명, 대사 줄이 모두 컷과 말하는 이를 가진다', () => {
  const data = load();
  assert.deepEqual(checkAll(data), []);
  assert.equal(data.placement.npcs.length, 14);
  assert.deepEqual(checkDialogue(data.dialogue), []);
});

test('GDD 가 좌표를 정한 인물은 옮기지 않았다', () => {
  const { placement } = load(), at = (id) => placement.npcs.find((n) => n.id === id);
  assert.deepEqual([placement.player.x, placement.player.y], [60, 0]);
  assert.deepEqual([at('escort_captain').x, at('escort_captain').y], [105.5, 3.3]);
  assert.deepEqual([at('guard_captain').x, at('guard_captain').y], [14, 0]);
  for (let i = 1; i <= 5; i++) assert.deepEqual([at(`guard_${i}`).x, at(`guard_${i}`).y], [10.5, i - 3]);
  for (const n of placement.npcs.filter((m) => m.id.startsWith('citizen'))) assert.ok(n.x >= 7 && n.x <= 8);
  for (const n of placement.npcs.filter((m) => m.id.startsWith('resident'))) assert.ok(n.x >= 107.5 && n.x <= 109.3);
});

test('화면 글 13개(T15 에 목표 머리글 goal_head 추가)가 모두 있고 config 의 이동 값이 TDD 4.1절과 같다', () => {
  const { uiText, cfg } = load();
  assert.equal(Object.keys(uiText).filter((k) => k !== 'version').length, 13);
  assert.deepEqual([cfg.move.player_r, cfg.move.npc_r, cfg.interact.on_m, cfg.interact.off_m], [0.3, 0.4, 2.0, 2.4]);
});
