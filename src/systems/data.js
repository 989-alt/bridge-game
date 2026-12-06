// 데이터 시스템. 데이터 네 개와 manifest.json 을 읽어 ctx.cfg·ctx.data 에 넣고, reset 에서 전령·NPC·카메라의 처음 값을 깐다. TDD 2.2절, 2.3절.
// 검사 오류는 console.error 로 낸다. 핵이 그것을 app.errors 로 센다.
import { checkAll } from '../logic/data-check.js';

export default {
  name: 'data',
  async load(ctx, loader) {
    const [cfg, dialogue, placement, uiText, map] = await Promise.all(
      ['data/config.json', 'data/dialogue.json', 'data/placement.json', 'data/ui_text.json', 'assets/map/manifest.json'].map((u) => loader.json(u)),
    );
    ctx.cfg = cfg;
    ctx.data = { dialogue, placement, uiText, map };
  },
  init(ctx) {
    const { dialogue, placement, uiText, map } = ctx.data;
    for (const e of checkAll({ cfg: ctx.cfg, dialogue, placement, uiText, map })) console.error(`데이터 검사: ${e}`);
  },
  reset(ctx) {
    const { placement } = ctx.data, p = placement.player;
    ctx.game.player = { x: p.x, y: p.y, facingDeg: p.facing_deg, ang: (p.facing_deg * Math.PI) / 180, speed: 0, moving: false, blend: 0 };
    ctx.game.npcs = placement.npcs.map((n) => ({
      id: n.id, role: n.role, model: n.model, x: n.x, y: n.y, facingDeg: n.facing_deg, r: ctx.cfg.move.npc_r,
      clip: n.clip, phase: n.phase, hideParts: n.hide_parts ?? [], talk: n.talk ?? null, talkAgain: n.talk_again ?? null,
    }));
    ctx.game.view = { x: p.x, y: p.y, zoom: ctx.cfg.zoom.start };
  },
  state(ctx) {
    const { dialogue, placement, map } = ctx.data;
    return {
      data: {
        lines: Object.values(dialogue.dialogues).reduce((n, d) => n + d.lines.length, 0),
        npcs: placement.npcs.length,
        cells: map.cells.length,
        colliders: map.colliders.length,
      },
    };
  },
};
