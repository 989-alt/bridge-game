// 바람(순수). 쌓은 시간에서 돌풍·바람 방향·묶음별 깜빡임을 내고, 화면 크기에서 눈 상자 크기를 낸다. TDD 2.2절, 3절 표.
// 식과 값은 시험 장면 그대로다(시험/src/main.js:32~33 잡음, :289~291 바람과 깜빡임, :153 눈 상자).

const h1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise1 = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };

export const GROUPS = 6; // fire0~3, torch, moon. 달은 깜빡이지 않지만 자리를 맞추려고 6개를 낸다(시험 main.js:291)

// 시간 t 의 바람. vec 는 세계 좌표의 바람 속도(m/s), wa 는 바람 방향(라디안), spd 는 세기.
export function windAt(t) {
  const gust = Math.pow(noise1(t * 0.21) * 0.65 + noise1(t * 0.63 + 9.0) * 0.35, 1.6), spd = 3.2 + 8.5 * gust;
  const wa = ((28 + 22 * (noise1(t * 0.11 + 3.0) - 0.5)) * Math.PI) / 180;
  const flicker = Array.from({ length: GROUPS }, (_, g) =>
    0.74 + 0.30 * noise1(t * 7.3 + g * 17.0) + 0.22 * noise1(t * 2.3 + g * 5.3) - 0.14 * gust * noise1(t * 11.0 + g * 3.1));
  return { gust, spd, wa, vec: [Math.cos(wa) * spd, Math.sin(wa) * spd, 0], flicker };
}

// 한 스텝. w = { t, phase, off:[x,y,z] } → 새 값. 시간·위상·눈이 밀린 거리는 dt 를 쌓은 것이다(시험 main.js:287, :290).
export function windStep(w, dt) {
  const t = w.t + dt, a = windAt(t);
  return { t, gust: a.gust, wa: a.wa, spd: a.spd, vec: a.vec, flicker: a.flicker, phase: w.phase + a.spd * dt,
    off: [w.off[0] + a.vec[0] * dt, w.off[1] + a.vec[1] * dt, w.off[2]] };
}

export const windStart = () => windStep({ t: 0, phase: 0, off: [0, 0, 0] }, 0);

// 눈 상자(세계 X, Y, Z 의 길이). 시험 장면은 화면 가로 20 m(게임 1배)에서 30×30×15 다.
// 화면이 넓어지면 같은 비율로 키우고, 좁아져도 줄이지 않는다. baseViewM = config view.base_view_m.
export const SNOW_BOX = [30, 30, 15];
export function snowBox(viewW, baseViewM) {
  const k = Math.max(1, viewW / baseViewM);
  return SNOW_BOX.map((s) => s * k);
}
