// 인물 움직임 지켜보기(순수). 최근 window_steps 스텝의 표본으로 멈춘 인물 수와 흔들리는 옷자락 수를 센다. TDD 2.2절, 6.2절(anim.frozen, wind.cloths, wind.nan).
// 표본은 인물마다 스텝마다 둘이다: 뼈대 값 배열(pose)과 옷자락 값 배열(cloth, m). 창 안에서 어느 한 값이라도 (최대 - 최소)가 문턱보다 크면 움직인 것이다.
// 표본이 하나뿐이면 (최대 - 최소)가 0 이라 전원이 멈춘 것이고 옷자락은 0 이다. 옷자락 표본에 수가 아닌 값이 있으면 그 스텝은 세지 않고 nan 을 하나 올린다.
// cfg = config.json 의 watch: { window_steps, pose_eps, cloth_eps_m }.

// sizes: 인물마다 { pose: 뼈대 값 개수, cloth: 옷자락 값 개수(옷자락이 없으면 0) }
export function createWatch(sizes, cfg) {
  const W = cfg.window_steps;
  return {
    cfg, head: 0, n: 0, nan: 0,
    actors: sizes.map(({ pose, cloth }) => ({ np: pose, nc: cloth, pose: new Float64Array(W * pose), cloth: new Float64Array(W * cloth), ok: new Uint8Array(W) })),
  };
}

// 한 스텝의 표본. poses[i], cloths[i] 는 인물 i 의 배열이다(길이는 createWatch 의 sizes 와 같다).
export function watchPush(w, poses, cloths) {
  const s = w.head;
  w.actors.forEach((a, i) => {
    a.pose.set(poses[i], s * a.np);
    const c = cloths[i];
    let fin = true;
    for (let k = 0; k < a.nc; k++) if (!Number.isFinite(c[k])) { fin = false; break; }
    if (fin) a.cloth.set(c, s * a.nc);
    else w.nan++;
    a.ok[s] = fin ? 1 : 0;
  });
  w.head = (s + 1) % w.cfg.window_steps;
  w.n = Math.min(w.cfg.window_steps, w.n + 1);
}

// 창 안(쓰인 칸만, ok 가 있으면 참인 칸만)에서 어느 값이든 (최대 - 최소) > eps 인가
function moved(buf, len, n, ok, eps) {
  for (let k = 0; k < len; k++) {
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s < n; s++) {
      if (ok && !ok[s]) continue;
      const v = buf[s * len + k];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (hi - lo > eps) return true;
  }
  return false;
}

// { frozen: 뼈대가 움직이지 않은 인물 수, cloths: 옷자락이 움직인 인물 수, nan: 수가 아닌 값이 나온 횟수(처음부터 쌓임) }
export function watchCount(w) {
  const { pose_eps, cloth_eps_m } = w.cfg;
  let frozen = 0, cloths = 0;
  for (const a of w.actors) {
    if (!moved(a.pose, a.np, w.n, null, pose_eps)) frozen++;
    if (a.nc > 0 && moved(a.cloth, a.nc, w.n, a.ok, cloth_eps_m)) cloths++;
  }
  return { frozen, cloths, nan: w.nan };
}
