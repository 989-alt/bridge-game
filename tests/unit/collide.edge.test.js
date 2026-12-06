import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBodies, overlapCount, moveCircle, walkGdd } from '../../src/logic/collide.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const map = read('../../assets/map/manifest.json'), pl = read('../../data/placement.json'), cfg = read('../../data/config.json');
const walk = walkGdd(map), R = cfg.move.player_r, NR = cfg.move.npc_r;
const bodies = buildBodies(map, pl.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, r: NR })));
const OPEN = { x: [-1e6, 1e6], y: [-1e6, 1e6] };

// p 에서 (ux, uy) 방향으로 step m 씩 n 번 민다. 각 스텝의 결과를 모은다.
function push(p, dir, step, n, bs, w = walk) {
  const out = [], len = Math.hypot(...dir), [ux, uy] = [dir[0] / len, dir[1] / len];
  for (let i = 0; i < n; i++) { p = moveCircle(p, { x: p.x + ux * step, y: p.y + uy * step }, R, bs, w); out.push(p); }
  return out;
}

test('쐐기: 난간과 원 사이 틈이 몸보다 좁은 곳으로 밀고 들어가면 이동을 버리고, 겹친 채 끝나는 스텝도 떨림도 없다', () => {
  // 난간(y 3.7)과 원(20, 3.2, r 0.4) 사이 틈은 0.1 m 로 전령 몸(0.6 m)보다 좁다. 원과 난간이 이루는 쐐기 안으로 민다.
  const wedge = [{ id: 'w', shape: 'circle', cx: 20, cy: 3.2, r: 0.4 }];
  for (const dir of [[0, 1], [-0.3, 1], [0.3, 1], [-1, 1], [1, 1]]) {
    const path = push({ x: 20, y: 2.4 }, dir, 0.145, 300, wedge);
    path.forEach((p, i) => assert.equal(overlapCount(p, R, wedge, walk), 0, `${dir} ${i}번째 스텝이 겹쳤다`));
    // 떨림 없음: 한 스텝에 가려던 거리보다 멀리 가지 않고, 앞뒤로 되돌아가지 않으며, 곧바로 밀면 끝에 같은 자리에 선다
    const all = [{ x: 20, y: 2.4 }, ...path];
    for (let i = 2; i < all.length; i++) {
      const a = [all[i - 1].x - all[i - 2].x, all[i - 1].y - all[i - 2].y], b = [all[i].x - all[i - 1].x, all[i].y - all[i - 1].y];
      assert.ok(Math.hypot(...b) <= 0.145 * 1.1, `${dir} ${i}번째 스텝이 너무 멀리 갔다`);
      assert.ok(a[0] * b[0] + a[1] * b[1] >= -1e-9, `${dir} ${i}번째 스텝이 되돌아갔다(떨림)`);
    }
    if (dir[0] === 0) assert.ok(path.slice(-40).every((p) => p.x === path[299].x && p.y === path[299].y), '끝이 떨린다');
  }
  // 쐐기 안쪽 끝에서도 겹침이 0 이다: 밀어내기를 두 번 해도 못 빠져나오는 자리는 이동을 버린다
  const stuck = moveCircle({ x: 20, y: 2.4 }, { x: 20, y: 3.3 }, R, wedge, walk);
  assert.equal(overlapCount(stuck, R, wedge, walk), 0);
  const squeeze = [{ shape: 'circle', cx: 20, cy: 3.0, r: 0.4 }, { shape: 'circle', cx: 20.9, cy: 3.0, r: 0.4 }]; // 둘 사이 0.1 m
  const r = moveCircle({ x: 20.45, y: 2.0 }, { x: 20.45, y: 3.0 }, R, squeeze, walk);
  assert.equal(r.discarded, true);
  assert.deepEqual([r.x, r.y], [20.45, 2.0]);
});

test('뚫지: dt 상한 0.05 로 뛰어 NPC 의 원과 한 줄로 선 병사 사이로 들어도 원을 뚫지 못하고 0.2 m 틈으로 빠져나가지 못한다', () => {
  const line = [-2, -1, 0, 1, 2].map((y, i) => ({ id: `s${i}`, shape: 'circle', cx: 60, cy: y, r: NR })); // 사이 틈 0.2 m
  const step = cfg.move.run * 0.05; // 0.145 m
  for (let y = -2; y <= 2; y += 0.05) {
    const path = push({ x: 64, y }, [-1, 0], step, 120, line, OPEN);
    path.forEach((p, i) => assert.equal(overlapCount(p, R, line, OPEN), 0, `y ${y.toFixed(2)} ${i}번째 스텝이 겹쳤다`));
    const last = path[path.length - 1];
    assert.ok(last.x >= 60, `y ${y.toFixed(2)} 줄 너머로 갔다: ${last.x}`);
  }
  // 대각으로 뛰어 들어도 같다
  for (let y = -2.6; y <= 2.6; y += 0.1) {
    const path = push({ x: 63, y: y + 2 }, [-Math.SQRT1_2, -Math.SQRT1_2], step, 100, line, OPEN);
    path.forEach((p) => assert.equal(overlapCount(p, R, line, OPEN), 0));
  }
  // 실제 배치의 병사 줄(x 10.5)도 범위 안에서 겹침이 없다
  for (let y = -3.7; y <= 3.7; y += 0.1) {
    for (const p of push({ x: 14, y }, [-1, 0], step, 60, bodies)) assert.equal(overlapCount(p, R, bodies, walk), 0);
  }
});

test('귀퉁이: 걷는 범위의 귀퉁이(x 11, y 3.7)에 대각으로 밀면 두 축이 다 갇히고, 한 축만 막히면 다른 축으로 미끄러진다', () => {
  const end = push({ x: 12, y: 3.0 }, [-Math.SQRT1_2, Math.SQRT1_2], 0.1, 60, bodies).pop();
  assert.deepEqual([end.x, end.y], [11, 3.7]);
  // x 가 막힌 채(x 11) 위로 미끄러진다
  const slide = moveCircle({ x: 11, y: 3.0 }, { x: 10.9, y: 3.1 }, R, bodies, walk);
  assert.deepEqual([slide.x, slide.y], [11, 3.1]);
  // y 가 막힌 채(y 3.7) 왼쪽으로 미끄러진다
  const slide2 = moveCircle({ x: 20, y: 3.7 }, { x: 19.9, y: 3.8 }, R, bodies, walk);
  assert.ok(Math.abs(slide2.x - 19.9) < 1e-9 && slide2.y === 3.7);
  // 반대쪽 귀퉁이들도 범위 안에 갇힌다
  for (const [cx, cy, ux, uy] of [[109, 3.7, 1, 1], [109, -3.7, 1, -1], [11, -3.7, -1, -1]]) {
    const q = push({ x: cx - Math.sign(ux) * 1, y: cy - Math.sign(uy) * 1 }, [ux * Math.SQRT1_2, uy * Math.SQRT1_2], 0.1, 120, []).pop();
    assert.ok(q.x >= 11 && q.x <= 109 && q.y >= -3.7 && q.y <= 3.7);
  }
});
