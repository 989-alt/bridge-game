// 화면 요소 로직(순수). 조작 안내 두 개의 켜짐과 꺼짐, 목표 줄의 흐림, 말 걸기 표시가 뜰 화면 자리, 읽을 글꼴. GDD 8절, TDD 2.2절.
// 안내 1 은 처음 움직일 때까지 뜬다. 안내 2 는 처음 움직인 때 켜져 hint.more_s 초 뒤 꺼지고 다시 켜지지 않는다. 휠은 안내를 넘기지 않는다.
import { gddToWorld, worldToScreen } from './coords.js';
import { gddToPixel } from './camera.js';

const EPS = 1e-6;

// 목표 두 줄. [화면 글의 키, 말 걸 인물 id]. 줄은 이 순서로 놓이고, 그 인물의 대화를 보면 흐려진다.
export const GOALS = [['goal_escort', 'escort_captain'], ['goal_guard', 'guard_captain']];

export const createHint = () => ({ moved: false, t: 0 });

// 걷는 화면(play)에서 처음 움직인 스텝이 0 이다. 그 뒤로는 시간만 센다(다시 움직여도 되돌아가지 않는다).
export function stepHint(h, dt, { play, moving }) {
  if (h.moved) return { moved: true, t: h.t + dt };
  return play && moving ? { moved: true, t: 0 } : h;
}

export const hintOf = (h, moreS) => ({ move: !h.moved, more: h.moved && h.t < moreS - EPS });

// 목표 줄마다 흐려졌는가(그 인물의 첫 대화를 봤는가)
export const goalsDim = (talked) => GOALS.map(([, id]) => talked[id] === true);

// 말 걸기 표시의 화면 자리(안쪽 해상도 화소). 대상의 머리 위 한 점이다: 발밑의 자리에서 키(m)만큼 화면 위로 올린다. 배율이 바뀌면 화소 비율이 같이 바뀐다.
//   npc: {x, y}(GDD).  heightM: 키.  view: {x, y, zoom}.  cfgView: config.view.  map: manifest(camera, origin_gdd).
export function markerSpot(npc, heightM, view, cfgView, map) {
  const vw = cfgView.base_view_m / view.zoom, o = map.origin_gdd;
  const foot = gddToPixel(npc.x, npc.y, view, vw, cfgView, map.camera, o), w = gddToWorld(npc.x, npc.y, o);
  const up = worldToScreen(w.X, w.Y, heightM, map.camera).v - worldToScreen(w.X, w.Y, 0, map.camera).v;
  return { sx: foot.sx, sy: foot.sy - (up * cfgView.width_px) / vw };
}

// config.fonts 에서 읽을 글꼴. null 인 것은 읽지 않는다(없는 파일을 부르지 않는다).
export const fontsToLoad = (fonts) => Object.entries(fonts || {}).filter(([, url]) => url).map(([key, url]) => ({ key, family: `bridge-${key}`, url }));
