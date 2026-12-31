// polePart.js — ชิ้นส่วนไม้หนุ่ม : ใช้บนแผนที่ที่มีจุดใน POLE_SPOTS
import { clearGrass } from './fieldEdit.js';
import { POLE_KIND, POLE_RULE } from './configPole.js';
import { cutPole, poleOffer, poleSpots, polesAt } from './poleRules.js';

export function polePart(g, S) {
  const spots = poleSpots(S.id);
  if (!spots.length) return null;
  clearGrass(S, spots.map((p) => ({ ...p, r: POLE_RULE.clear })), 0);
  return {
    id: 'pole',
    things: () => polesAt(g, S.id).map(({ i, x, z }) => ({ kind: POLE_KIND, i, x, z, r: POLE_RULE.r })),
    offers: { [POLE_KIND]: (game, i) => poleOffer(game, S.id, i) },
    acts: { [POLE_KIND]: (game, site, o) => cutPole(game, S.id, o.i) },
    view: (m) => import('./poleView.js').then((x) => x.createPoleView(m)),
  };
}
