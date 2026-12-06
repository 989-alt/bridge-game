// 활성 광원 고르기(순수). 빛 묶음마다 카메라 초점에 가장 가까운 광원을 고른다. TDD 3.1절.
// 거리는 바닥(X, Y) 거리다. 동률은 id 가 앞선 쪽이다. 횃불은 가장 가까운 것과 그 짝(그것에 가장 가까운 같은 묶음 광원)을 한 쌍으로 낸다.
// 앞 프레임을 기억하지 않는다 — 같은 입력에 늘 같은 답이다.

const d2 = (l, X, Y) => (l.pos[0] - X) ** 2 + (l.pos[1] - Y) ** 2;
const nearest = (list, X, Y) => list.reduce((best, l) => {
  if (!best) return l;
  const a = d2(l, X, Y), b = d2(best, X, Y);
  return a < b || (a === b && l.id < best.id) ? l : best;
}, null);

// lights: manifest.lights, groups: manifest.light_groups, (X, Y): 초점(세계 좌표) → { 묶음: [광원, ...] }
export function pickLights(lights, groups, X, Y) {
  return Object.fromEntries(groups.map((g) => {
    const list = lights.filter((l) => l.group === g), first = nearest(list, X, Y);
    if (!first || first.kind !== 'torch') return [g, first ? [first] : []];
    const mate = nearest(list.filter((l) => l !== first), first.pos[0], first.pos[1]);
    return [g, mate ? [first, mate] : [first]];
  }));
}
