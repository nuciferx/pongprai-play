// bushPart.js — ชิ้นส่วนพุ่มไม้ : ใช้บนแผนที่ที่มีจุดใน BUSH_SPOTS
import { BUSH, BUSH_KIND } from './configBush.js';
import { bushOffer, bushSpots, bushesAt, cutBush } from './bushRules.js';
import { clearGrass } from './fieldEdit.js';

export function bushPart(g, S) {
  const spots = bushSpots(S.id);
  if (!spots.length) return null;
  clearGrass(S, spots.map((p) => ({ ...p, r: BUSH.clear })), 0);
  return {
    id: 'bush',
    things: () => bushesAt(g, S.id).map(({ i, x, z }) => ({ kind: BUSH_KIND, i, x, z, r: BUSH.r })),
    offers: { [BUSH_KIND]: (game, i) => bushOffer(game, S.id, i) },
    acts: { [BUSH_KIND]: (game, site, o) => cutBush(game, S.id, o.i) },
    view: (m) => import('./bushView.js').then((x) => x.createBushView(m)),
  };
}
