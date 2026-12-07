// T16-lowend (B): 품질 단계 고르기와 첫 실행 자동 측정(logic/quality.js), config.quality 형식.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickQuality, createProbe, probeFrame, median, checkQuality, QUALITY_NAMES } from '../../src/logic/quality.js';

const cfg = JSON.parse(fs.readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8')), Q = cfg.quality, A = Q.auto;

test('config.quality: high·low 두 단계가 있고 형식이 맞다, high 는 지금 그대로(배율 1·MSAA 4·눈 1·시차 2층·그림자 512·천 4/2)', () => {
  assert.deepEqual(checkQuality(Q), []);
  assert.deepEqual(Object.keys(Q.tiers).sort(), [...QUALITY_NAMES].sort());
  assert.deepEqual(Q.tiers.high, { scale: 1, msaa: 4, snow: 1, parallax_layers: 2, shadow_tile: 512, cloth_sub: 4, garment_sub: 2 });
  for (const k of Object.keys(Q.tiers.high)) assert.ok(Q.tiers.low[k] <= Q.tiers.high[k], `low.${k} 가 high 보다 크다`);
  assert.ok(checkQuality({ ...Q, tiers: { high: Q.tiers.high } }).length > 0);
});

test('고르는 차례: ?quality → 재생 도구는 기본값 → 저장값 → 기본값 + 자동 측정', () => {
  assert.deepEqual(pickQuality({ param: 'low', stored: 'high', qa: true }, Q), { name: 'low', source: 'url', probe: false });
  assert.deepEqual(pickQuality({ param: 'high', stored: 'low', qa: false }, Q), { name: 'high', source: 'url', probe: false });
  assert.deepEqual(pickQuality({ param: null, stored: 'low', qa: true }, Q), { name: Q.default, source: 'qa', probe: false });
  assert.deepEqual(pickQuality({ param: 'ultra', stored: 'low', qa: false }, Q), { name: 'low', source: 'stored', probe: false });
  assert.deepEqual(pickQuality({ param: null, stored: null, qa: false }, Q), { name: Q.default, source: 'default', probe: true });
  assert.deepEqual(pickQuality({ param: null, stored: 'junk', qa: false }, Q), { name: Q.default, source: 'default', probe: true });
});

const feed = (ms, sec, playing = true, p = createProbe()) => { for (let t = 0; t < sec; t += ms / 1000) probeFrame(p, ms, playing, A); return p; };

test('자동 측정: 걷는 화면 프레임 간격 중앙값이 slow_ms 를 넘으면 low, 아니면 high', () => {
  assert.equal(feed(1000 / 60, 10).verdict, 'high');
  assert.equal(feed(1000 / 30, 10).verdict, 'low');      // 33 ms > 25 ms
  assert.equal(feed(1000 / 20, 10).verdict, 'low');
  assert.equal(feed(22, 10).verdict, 'high');
  const p = feed(1000 / 60, A.skip_s + A.probe_s + 0.1);
  assert.ok(p.done && p.samples.length >= A.min_frames);
  assert.ok(p.samples.length <= Math.ceil((A.probe_s + 0.1) * 60) + 1, '처음 skip_s 초는 버린다');
});

test('자동 측정: 보이는 상태에서 매 프레임 300 ms 인 아주 느린 기기도 판정이 끝나 low 가 된다', () => {
  const p = feed(300, 30);
  assert.ok(p.done, `표본 ${p.samples.length}, 시간 ${p.t}`);
  assert.equal(p.verdict, 'low'); assert.equal(p.median, 300);
  assert.equal(feed(1000, 60).verdict, 'low');
});

test('자동 측정: 세지 않는 프레임(제목 화면·탭 숨김·숨김에서 돌아온 첫 프레임)은 넣지 않고, 끝난 뒤에는 바뀌지 않는다', () => {
  assert.equal(feed(50, 20, false).done, false);
  const p = createProbe();
  for (let i = 0; i < 50; i++) probeFrame(p, 5000, false, A);
  assert.equal(p.done, false); assert.equal(p.t, 0);
  feed(1000 / 60, 10, true, p); assert.equal(p.verdict, 'high');
  feed(100, 10, true, p); assert.equal(p.verdict, 'high');
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 3, 2]), 2.5);
});
