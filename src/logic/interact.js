// 말 걸기 대상 고르기(순수). GDD 6.3절, TDD 4.1절 interact. 2.0 m 안에서 켜지고 2.4 m 를 넘어야 꺼진다(경계에서 깜박이지 않게).
// 말 걸 수 있는 인물은 talk 가 있는 NPC 뿐이다(병사·시민·주민은 대상이 되지 않는다). 거리는 전령과 인물 중심 사이다.
//   prev: 지금 켜진 대상 id 나 null.  player: {x, y}.  npcs: [{id, x, y, talk}].  cfg: config.interact.
export function pickTarget(prev, player, npcs, { on_m, off_m }) {
  const talkable = npcs.filter((n) => n.talk);
  const dist = (n) => Math.hypot(n.x - player.x, n.y - player.y);
  const keep = prev && talkable.find((n) => n.id === prev);
  if (keep && dist(keep) <= off_m) return prev;
  let best = null, bestD = Infinity;
  for (const n of talkable) { const d = dist(n); if (d <= on_m && d < bestD) { best = n.id; bestD = d; } }
  return best;
}
