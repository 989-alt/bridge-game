// 하위 스텝 계획(순수). 화면 주사율 루프의 실제 간격 dt 를 크기 h ≤ loop.sub_dt 인 같은 크기 하위 스텝 n 개로 나눈다(T16).
// 예전 핵은 dt 를 0.05 초에서 잘라 한 번만 돌렸다. 20 fps 아래에서는 게임 시간이 실제보다 늦게 흘러 걷기·대화·눈이 슬로 모션이 됐다.
// 이제 dt 를 다 쓴다: 15 fps(dt 1/15)면 1/30 초 두 번. 천·옷자락 풀이는 한 번에 1/30 초까지만 시간을 쓰므로(cloth.js·garment.js) h 도 그 안이다.
// 같은 크기로 나누는 까닭: 남은 시간을 다음 프레임에 넘기는 고정 크기 누적은 보간 없이 그리면 0 스텝·2 스텝 프레임이 섞여 144 Hz 화면에서 떨린다.
// dt ≤ sub_dt 면 나누지 않는다(n = 1, h = dt) — 재생 도구의 고정 dt 1/60 은 비트까지 예전과 같다.
// 상한: n 은 max_sub 를 넘지 않는다. dt 가 max_sub × sub_dt 를 넘는 긴 멈춤(탭 전환 등)은 그만큼만 돌고 나머지(dropped)는 버린다.
// loop = config.loop { sub_dt, max_sub, eps, budget_ms }. eps 는 sub_dt 를 아주 조금 넘는 간격(30 fps 의 33.34 ms)을 한 스텝으로 보는 비율 여유다.
// costMs(선택) = 하위 스텝 하나에 든 CPU 시간(핵이 잰 이동 평균). CPU 가 너무 느려 하위 스텝을 늘릴수록 프레임이 더 길어지는 악순환을 막으려고,
// 한 프레임의 로직이 budget_ms 를 넘지 않게 하위 스텝 수 상한을 floor(budget_ms / costMs) 로 낮춘다(1 아래로는 안 내림).
// 이때 시간은 잃지 않는다(수정 1회차): 스텝 수를 줄인 만큼 스텝 크기 h 를 키운다(h 는 sub_dt 를 넘을 수 있다). 이동·대화·카메라·바람은 dt 에 비례하거나
// 지수 식이라 큰 dt 에서도 경과 시간만큼 간다. 시간을 잃는 것은 한 번에 1/30 초까지만 푸는 천·옷자락뿐이다(그 풀이만 늦게 따라온다).
// 버리는 시간(dropped)은 상한 max_sub × sub_dt 를 넘는 긴 멈춤의 나머지뿐이다.
export function planSteps(dt, loop, costMs = 0) {
  if (!(dt > 0) || !Number.isFinite(dt)) return { n: 0, h: 0, dropped: 0 };
  const { sub_dt: sub, max_sub: max, eps = 0 } = loop;
  if (dt <= sub * (1 + eps)) return { n: 1, h: dt, dropped: 0 };
  const cap = sub * max, t = Math.min(dt, cap);
  const budgetN = costMs > 0 && loop.budget_ms > 0 ? Math.max(1, Math.floor(loop.budget_ms / costMs)) : max;
  const n = Math.max(1, Math.min(max, budgetN, Math.ceil(t / sub - 1e-9)));
  return { n, h: t / n, dropped: dt - t };
}
