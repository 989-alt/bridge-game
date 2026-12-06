import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWatch, watchPush, watchCount } from '../../src/logic/anim-watch.js';

const cfg = JSON.parse(readFileSync(new URL('../../data/config.json', import.meta.url))).watch;

test('창이 찬 뒤: 뼈대가 도는 인물은 멈춘 수에서 빠지고, 옷자락이 흔들리는 인물만 센다', () => {
  const w = createWatch([{ pose: 2, cloth: 3 }, { pose: 2, cloth: 3 }, { pose: 2, cloth: 0 }], cfg);
  for (let s = 0; s < 300; s++) {
    const a = Math.sin(s * 0.1);
    watchPush(w, [[a, 1], [0.5, 0.5], [a * 0.01, 0]], [[0, a * 0.01, 0], [0.2, 0.2, 0.2], []]);
  }
  assert.deepEqual(watchCount(w), { frozen: 1, cloths: 1, nan: 0 });
});

test('창은 최근 window_steps 스텝뿐이다: 오래전에 움직였어도 지금 window_steps 동안 그대로면 멈춘 것이다', () => {
  const w = createWatch([{ pose: 1, cloth: 1 }], cfg);
  for (let s = 0; s < 50; s++) watchPush(w, [[s]], [[s * 0.01]]);
  assert.deepEqual(watchCount(w), { frozen: 0, cloths: 1, nan: 0 });
  for (let s = 0; s < cfg.window_steps - 1; s++) watchPush(w, [[7]], [[0.3]]);
  assert.equal(watchCount(w).frozen, 0, '창 안에 움직인 마지막 표본이 아직 남아 있다');
  watchPush(w, [[7]], [[0.3]]);
  assert.deepEqual(watchCount(w), { frozen: 1, cloths: 0, nan: 0 });
});
