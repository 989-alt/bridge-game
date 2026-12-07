// 화로·횃불 깜빡임(T14, config view.look.flicker): 넓은 바닥 불빛이 ±10 % 안에서만 흔들리고 1 Hz 넘는 떨림이 작다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { windAt, setFlicker, GROUPS } from '../../src/logic/wind.js';

const FL = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')).view.look.flicker;
const FS = 240, T = 300;
const series = (g) => { const a = new Float64Array(FS * T); for (let i = 0; i < a.length; i++) a[i] = windAt(i / FS).flicker[g]; return a; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
// 1 초 이동평균을 뺀 나머지 = 1 Hz 넘는 떨림
function hf(a) { const out = []; let acc = 0; for (let i = 0; i < a.length; i++) { acc += a[i]; if (i >= FS) { acc -= a[i - FS]; out.push(a[i - FS / 2] - acc / FS); } } const m = mean(out); return Math.sqrt(out.reduce((s, v) => s + (v - m) ** 2, 0) / out.length); }

test('진폭 합이 base 의 10 % 를 넘지 않게 config 에 있다', () => {
  const sum = FL.terms.reduce((s, k) => s + k.amp, 0) + (FL.gust ? FL.gust.amp : 0);
  assert.ok(sum <= 0.10 * FL.base + 1e-12, `${sum}`);
});

test('setFlicker 전에는 깜빡이지 않고(1), 뒤에는 묶음마다 base ±10 % 안이며 평균은 base 다', () => {
  setFlicker(null);
  assert.deepEqual(windAt(3.7).flicker, new Array(GROUPS).fill(1));
  setFlicker(FL);
  for (let g = 0; g < GROUPS; g++) {
    const a = series(g); let lo = Infinity, hi = -Infinity; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    assert.ok(lo >= FL.base * 0.9 && hi <= FL.base * 1.1, `묶음 ${g}: ${lo}~${hi}`);
    assert.ok(Math.abs(mean(a) - FL.base) < 0.01, `묶음 ${g} 평균 ${mean(a)}`);
  }
  setFlicker(null);
});

test('1 Hz 넘는 떨림의 표준편차가 0.015 아래다(T14 전 시험 장면 식은 0.076)', () => {
  setFlicker(FL);
  for (let g = 0; g < GROUPS; g++) assert.ok(hf(series(g)) < 0.015, `묶음 ${g}`);
  setFlicker(null);
});
