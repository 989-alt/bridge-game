// 품질 단계(순수, T16). config.quality 의 단계(high = 지금 그대로, low = 내장 그래픽용)를 고르고, 첫 실행 때 걷는 화면 프레임 시간을 재어 자동으로 low 로 내린다.
// 고르는 차례: 주소 ?quality=low|high → 재생 도구(?qa=1)면 기본값(저장값·자동 측정을 쓰지 않는다: 대본은 기기와 무관해야 한다) → localStorage 저장값 → 기본값 + 자동 측정.
// three·DOM 을 읽지 않는다. 주소·저장소를 읽고 쓰는 것은 systems/world.js 다.

export const QUALITY_NAMES = ['high', 'low'];
const TIER_NUMS = ['scale', 'msaa', 'snow', 'parallax_layers', 'shadow_tile', 'cloth_sub', 'garment_sub'];
const AUTO_NUMS = ['skip_s', 'probe_s', 'slow_ms', 'min_frames'];

// q = config.quality. param = 주소의 quality 값, stored = 저장값, qa = 재생 도구인가.
// 돌려주는 것: { name, source: 'url'|'qa'|'stored'|'default', probe: 자동 측정을 할까 }
export function pickQuality({ param, stored, qa }, q) {
  if (QUALITY_NAMES.includes(param)) return { name: param, source: 'url', probe: false };
  if (qa) return { name: q.default, source: 'qa', probe: false };
  if (QUALITY_NAMES.includes(stored)) return { name: stored, source: 'stored', probe: false };
  return { name: q.default, source: 'default', probe: true };
}

export const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// 자동 측정. 셀 프레임(count)만 센다: 걷는 화면이고, 탭이 보이고, 숨김에서 돌아온 직후 첫 프레임이 아닌 것(부르는 쪽 world.frame 이 정한다).
// 처음 skip_s 초(셰이더 첫 컴파일·그림 첫 업로드)는 버리고 그 뒤 probe_s 초의 프레임 간격을 모은다. 표본이 min_frames 에 못 미치면 더 모은다.
// 보이는 상태의 긴 프레임(250 ms 를 넘어도)은 그대로 센다 — 아주 느린 기기도 끝내 판정이 나야 한다(수정 1회차).
// 끝나면 done = true, median(ms), verdict = 중앙값 > slow_ms 이면 'low', 아니면 'high'. 표본 배열을 고쳐 쓰므로 같은 객체를 돌려준다.
export const createProbe = () => ({ t: 0, samples: [], done: false, median: NaN, verdict: null });
export function probeFrame(p, ms, count, a) {
  if (p.done || !count || !(ms > 0) || !Number.isFinite(ms)) return p;
  p.t += ms / 1000;
  if (p.t <= a.skip_s) return p;
  p.samples.push(ms);
  if (p.t >= a.skip_s + a.probe_s && p.samples.length >= a.min_frames) {
    p.done = true; p.median = median(p.samples); p.verdict = p.median > a.slow_ms ? 'low' : 'high';
  }
  return p;
}

// config.quality 형식 검사(data-check 가 부른다). 빈 목록이 통과.
export function checkQuality(q) {
  const err = [];
  if (!q) return ['config: quality 가 없다'];
  if (!QUALITY_NAMES.includes(q.default)) err.push(`config: quality.default ${q.default} 가 ${QUALITY_NAMES.join('·')} 가 아니다`);
  if (typeof q.storage_key !== 'string' || !q.storage_key) err.push('config: quality.storage_key 가 없다');
  for (const n of QUALITY_NAMES) for (const k of TIER_NUMS) if (!Number.isFinite(q.tiers?.[n]?.[k])) err.push(`config: quality.tiers.${n}.${k} 가 수가 아니다`);
  for (const k of AUTO_NUMS) if (!Number.isFinite(q.auto?.[k])) err.push(`config: quality.auto.${k} 가 수가 아니다`);
  return err;
}
