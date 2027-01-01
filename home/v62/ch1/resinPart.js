// resinPart.js — ชิ้นส่วนยางไม้ : ใช้บนแผนที่ที่มีต้นสน
import { RESIN_KIND, RESIN_RULE } from './configTorch.js';
import { resinAt, resinOffer, resinTrees, scrapeResin } from './resinRules.js';

export const resinPart = (g, S) => (resinTrees(S).length ? {
  id: 'resin',
  things: () => resinAt(g, S).map(({ i, x, z, r }) => ({ kind: RESIN_KIND, i, x, z, r: r + RESIN_RULE.r })),
  offers: { [RESIN_KIND]: (game, i) => resinOffer(game, S, i) },
  acts: { [RESIN_KIND]: (game, site, o) => scrapeResin(game, S, o.i) },
  view: (m) => import('./resinView.js').then((x) => x.createResinView(m)),
} : null);
