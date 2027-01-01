// stonePart.js — ชิ้นส่วนก้อนหินเก็บได้ : ใช้บนแผนที่ที่มีจุดใน STONE_SPOTS
import { STONE, STONE_KIND } from './configStone.js';
import { hasStones, pickStone, stoneOffer, stonesAt } from './stoneRules.js';

export const stonePart = (g, S) => (hasStones(S.id) ? {
  id: 'stone',
  things: () => stonesAt(g, S.id).map(({ i, x, z }) => ({ kind: STONE_KIND, i, x, z, r: STONE.r })),
  offers: { [STONE_KIND]: (game, i) => stoneOffer(game, S.id, i) },
  acts: { [STONE_KIND]: (game, site, o) => pickStone(game, S.id, o.i) },
  view: (m) => import('./stoneView.js').then((x) => x.createStoneView(m)),
} : null);
