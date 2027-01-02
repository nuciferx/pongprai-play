// tinderPart.js — ชิ้นส่วนกิ่งไม้และหญ้าแห้งริมทาง : ใช้บนแผนที่ที่มีจุดใน TINDER_SPOTS
import { TINDER, TINDER_KIND } from './configTinder.js';
import { hasTinder, pickTinder, tinderAt, tinderOffer } from './tinderRules.js';

export const tinderPart = (g, S) => (hasTinder(S.id) ? {
  id: 'tinder',
  things: () => tinderAt(g, S.id).map(({ i, x, z }) => ({ kind: TINDER_KIND, i, x, z, r: TINDER.r })),
  offers: { [TINDER_KIND]: (game, i) => tinderOffer(game, S.id, i) },
  acts: { [TINDER_KIND]: (game, site, o) => pickTinder(game, S.id, o.i) },
  view: (m) => import('./tinderView.js').then((x) => x.createTinderView(m)),
} : null);
