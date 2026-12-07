import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createZoom, wheelTarget, stepZoom } from '../../src/logic/zoom.js';

const cfg = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')), Z = cfg.zoom, DT = 1 / 60;
const run = (s, dy, sec, locked) => { for (let i = 0; i < Math.round(sec * 60); i++) s = stepZoom(s, i === 0 ? dy : 0, DT, Z, locked); return s; };

test('휠 한 칸(-100)은 목표 배율에 exp(0.12)를 곱한다', () => {
  assert.ok(Math.abs(wheelTarget(1, -100, Z) - Math.exp(0.12)) < 1e-12);
  assert.ok(Math.abs(wheelTarget(1, 100, Z) - Math.exp(-0.12)) < 1e-12);
});

test('배율 값: 처음 0.6·최대 1.2 는 사용자 승인(2026-12-07), 최소는 승인 0.3 을 카메라 자리 제한만으로 다리 전 구간이 되는 0.45 로 올림(T14 수정 1회차)', () => {
  assert.deepEqual([Z.start, Z.min, Z.max], [0.6, 0.45, 1.2]);
});

test('처음 배율은 start 이고 휠이 없으면 그대로다', () => {
  const s = run(createZoom(Z.start), 0, 1);
  assert.equal(s.zoom, Z.start); assert.equal(s.target, Z.start);
});

test('당기는 휠 40칸이면 최대 배율(max)에 닿고 지금 배율이 목표를 따라가 맞춘다', () => {
  let s = createZoom(Z.start);
  for (let i = 0; i < 40; i++) s = stepZoom(s, -100, DT, Z, false);
  assert.equal(s.target, Z.max);
  s = run(s, 0, 3);
  assert.equal(s.zoom, Z.max); // 0.0001 아래면 목표에 맞춘다
});

test('따라가기는 값 9 의 지수다: 한 스텝에 1 - exp(-9/60) 만큼 간다', () => {
  const s = stepZoom({ zoom: 1, target: 2 }, 0, DT, Z, false);
  assert.ok(Math.abs(s.zoom - (1 + (1 - Math.exp(-9 / 60)))) < 1e-12);
});
