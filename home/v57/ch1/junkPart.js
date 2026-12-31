// junkPart.js — ชิ้นส่วนกองขยะและซากในทุ่ง : ของที่แตะได้ ปุ่มคุ้ย กันเดินทะลุ และภาพ · แผนที่ที่ไม่มีกองใน JUNK_PILES = ไม่ใช้
import { JUNK_KIND, JUNK_PILES, JUNK_VIEW } from './configJunk.js';
import { clearGrass } from './fieldEdit.js';
import { circlesOf, dig, junkOffer, unearth } from './junkRules.js';
import { pushOut } from './placeRules.js';

export function junkPart(g, S) {
  const piles = Object.entries(JUNK_PILES).filter(([, p]) => p.map === S.id);
  if (!piles.length) return null;
  const things = piles.map(([id, p]) => ({ kind: JUNK_KIND, i: id, x: p.x, z: p.z, r: p.r })), rings = piles.flatMap(([, p]) => circlesOf(p));
  clearGrass(S, rings, JUNK_VIEW.clear);
  return {
    id: 'junk', things: () => things,
    offers: { [JUNK_KIND]: junkOffer }, acts: { [JUNK_KIND]: (game, site, o) => (o.lay ? unearth(game, o.i, o.lay) : dig(game, o.i)) },
    block(p, from, radius) { for (const c of rings) pushOut(p, c, c.r + radius); },
    view: (m) => import('./junkView.js').then((v) => v.createJunkViews(m, piles)),
  };
}
