// 이동 로직(순수). 화면 기준 여덟 방향을 바닥 방향으로 바꾸고, 속도·방향·서기/걷기/뛰기 섞임을 낸다. TDD 3절 표, 6.2절(player.*).
// 시험 장면 main.js:278~299(입력·이동), :306~309(섞임)을 옮겼다. 속도와 가속 값은 config.json 의 move 에서 온다.
// 자리는 여기서 제안만 한다(x, y 는 충돌 전 자리). 충돌은 collide.js, 막혔을 때 속도 죽이기와 섞임은 settleMove 가 맡는다.
import { screenDirToGdd } from './coords.js';

// 섞임 문턱(시험 main.js:306): 속도 0.9 까지 서기 → 걷기, 1.6~2.5 사이에서 걷기 → 뛰기(smoothstep). 최소 위상 속도 0.2 주기 / 걷기 한 주기(시험 main.js:308)
const MV_FULL = 0.9, RUN_FROM = 1.6, RUN_SPAN = 0.9, IDLE_CYCLES = 0.2;
const BLOCK_RATIO = 0.6; // 한 스텝에 기대한 거리의 이 비율보다 덜 가면 막혔다고 본다(시험 main.js:303)
const DEG = 180 / Math.PI;

export const norm360 = (d) => ((d % 360) + 360) % 360;
const round6 = (v) => Math.round(v * 1e6) / 1e6; // 45도 배수가 1e-14 쯤 어긋나 찍히지 않게
// 가까운 쪽으로 도는 각 차이(라디안, -π ~ π)
export const shortestArc = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const standBlend = () => ({ idle: 1, walk: 0, run: 0, phase: 0 });

// 처음 상태. facingDeg 는 placement 의 facing_deg.
export function createMover(x, y, facingDeg) {
  return { x, y, facingDeg: norm360(facingDeg), ang: (facingDeg * Math.PI) / 180, speed: 0, moving: false, phase: 0, dist: 0, blend: standBlend() };
}

// 속도로 섞은 무게(시험 main.js:306~307). 걷기와 뛰기는 한 위상으로 묶는다.
export function blendOf(speed, phase) {
  const mv = Math.min(1, speed / MV_FULL), rr = Math.min(1, Math.max(0, (speed - RUN_FROM) / RUN_SPAN)), rw = rr * rr * (3 - 2 * rr);
  return { idle: 1 - mv, walk: mv * (1 - rw), run: mv * rw, phase, rw };
}

// 한 스텝. inp = { ix(오른쪽 +1), iy(위쪽 +1), run }, o = { mv(config.move), cam(manifest.camera), cycle, lock }.
// cycle = { walkSec, runSec, walkMps, runMps }: 동작 한 주기의 길이(초)와 그 동안 실제로 나아가는 속도(m/s).
// lock.move 가 참이거나 lock.faceTo 가 수이면 입력을 버린다(속도는 자연히 0 으로 간다). lock.faceTo 가 수이면 0.2초 안에 그 각(도)으로 돈다.
export function stepMove(m, inp, dt, { mv, cam, cycle, lock = {} }) {
  const live = !lock.move && typeof lock.faceTo !== 'number', ix = live ? inp.ix : 0, iy = live ? inp.iy : 0, moving = ix !== 0 || iy !== 0;
  const target = moving ? (live && inp.run ? mv.run : mv.walk) : 0;
  // 속도는 목표로 지수 접근한다: v(t) = target + (v0 - target)·e^(-accel·t). 한 스텝의 거리는 그 식을 dt 동안 해석적으로 적분한 값이다(T16 수정 2회차).
  // 예전에는 스텝 끝 속도 × dt 였다 — 가속·감속 중에는 스텝이 클수록 거리가 커져 fps 마다 달랐다(15 fps 하위 스텝 1/15 s 에서 1초 출발 거리 +2.4 %).
  const decay = Math.exp(-dt * mv.accel), gain = mv.accel > 0 ? (1 - decay) / mv.accel : dt;
  const travel = target * dt + (m.speed - target) * gain;
  let speed = m.speed + (target - m.speed) * (1 - decay);
  if (!moving && speed < mv.stop_eps) speed = 0;
  let { ang, facingDeg, x, y } = m, dist = 0;
  if (moving) {
    const { dx, dy } = screenDirToGdd(ix, iy, cam), th = Math.atan2(dy, dx);
    facingDeg = norm360(round6(th * DEG));
    ang += shortestArc(ang, th) * (1 - Math.exp(-dt * mv.turn));
    dist = travel; x += dx * dist; y += dy * dist;
  } else if (typeof lock.faceTo === 'number') {
    const goal = (lock.faceTo * Math.PI) / 180, da = shortestArc(ang, goal), step = (Math.PI / 0.2) * dt; // 반 바퀴도 0.2초
    ang = Math.abs(da) <= step + 1e-9 ? goal : ang + Math.sign(da) * step;
    facingDeg = norm360(round6(lock.faceTo));
  }
  ang = Math.atan2(Math.sin(ang), Math.cos(ang));
  return { ...m, x, y, speed, ang, facingDeg, moving, dist };
}

// 충돌 뒤. 움직이려 했는데 기대한 거리의 0.6 배도 못 갔으면 속도를 죽이고(실제로 간 속도를 넘지 않게), 속도로 섞임과 위상을 낸다.
// 실제로 간 속도로 자르는 것은 시험 장면에 없는 보탬이다: 감쇠만 하면 뛰며 벽을 밀 때 가속과 감쇠가 맞물려 속도 약 0.5 로 수렴해 걷기 동작이 남는다.
// prev = 이 스텝 시작의 상태, next = stepMove 가 낸 상태에 충돌 뒤 자리(x, y)를 넣은 것.
export function settleMove(prev, next, dt, { mv, cycle }) {
  let speed = next.speed;
  const moved = Math.hypot(next.x - prev.x, next.y - prev.y);
  if (next.moving && moved < BLOCK_RATIO * next.dist) speed = Math.min(speed * Math.exp(-dt * mv.blocked_damp), moved / dt);
  const b = blendOf(speed, prev.phase), rw = b.rw;
  const fq = (1 - rw) * (speed / cycle.walkMps) / cycle.walkSec + rw * (speed / cycle.runMps) / cycle.runSec;
  const phase = (prev.phase + Math.max(fq, IDLE_CYCLES / cycle.walkSec) * dt) % 1;
  return { ...next, speed, phase, blend: { idle: b.idle, walk: b.walk, run: b.run, phase } };
}
