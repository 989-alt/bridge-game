import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createZoom, stepZoom } from '../../src/logic/zoom.js';

const cfg = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')), Z = cfg.zoom, DT = 1 / 60;
const roll = (s, dy, n = 1) => { for (let i = 0; i < n; i++) s = stepZoom(s, dy, DT, Z, false); return s; };

test('한계(min, max)에서 같은 쪽으로 더 굴려도 목표가 그대로고 반대쪽 한 칸이 바로 벗어난다', () => {
  let s = roll(createZoom(Z.start), -100, 60);
  assert.equal(s.target, Z.max);
  s = roll(s, -100, 5);
  assert.equal(s.target, Z.max);
  s = roll(s, 100);
  assert.ok(s.target < Z.max && Math.abs(s.target - Z.max * Math.exp(-0.12)) < 1e-12);
  s = roll(createZoom(Z.start), 100, 60);
  assert.equal(s.target, Z.min);
  s = roll(s, 100, 5);
  assert.equal(s.target, Z.min);
  s = roll(s, -100);
  assert.ok(s.target > Z.min);
});

test('한 프레임에 휠 값 5000 이 들어와도 목표는 min 에 갇히고 배율은 유한하다', () => {
  const s = roll(createZoom(Z.start), 5000, 120);
  assert.equal(s.target, Z.min); assert.ok(Number.isFinite(s.zoom)); assert.equal(s.zoom, Z.min);
  const t = roll(createZoom(Z.start), -5000, 120);
  assert.equal(t.target, Z.max);
});

test('당기는 휠을 굴리다 따라가는 도중에 미는 쪽으로 뒤집으면 목표가 바로 반대로 가고 지금 배율은 튀지 않는다', () => {
  let s = roll(createZoom(Z.start), -100, 5);
  const before = s;
  s = roll(s, 1000);
  assert.ok(s.target < before.target, '목표가 바로 내려가야 한다');
  assert.ok(Math.abs(s.zoom - (before.zoom + (s.target - before.zoom) * (1 - Math.exp(-Z.follow * DT)))) < 1e-12, `배율이 튀었다 ${before.zoom} → ${s.zoom}`);
  const a = s.zoom; s = roll(s, 0, 30);
  assert.ok(s.zoom < a, '뒤집은 뒤 배율이 이어서 내려간다');
});

test('잠금 동안의 휠은 버리고 풀린 뒤에도 한꺼번에 먹지 않는다', () => {
  let s = createZoom(1);
  for (let i = 0; i < 30; i++) s = stepZoom(s, -100, DT, Z, true);
  assert.equal(s.target, 1); assert.equal(s.zoom, 1);
  s = stepZoom(s, 0, DT, Z, false);
  assert.equal(s.target, 1);
  s = stepZoom(s, -100, DT, Z, false);
  assert.ok(Math.abs(s.target - Math.exp(0.12)) < 1e-12);
});
