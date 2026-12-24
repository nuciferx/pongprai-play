// junkPart.js — ชิ้นส่วนกองขยะ : ของที่แตะได้ ปุ่มคุ้ย กันเดินทะลุ และภาพ · แผนที่ที่ไม่มีกองใน JUNK_PILES = ไม่ใช้
import { JUNK_KIND, JUNK_PILES } from './configJunk.js';
import { dig, junkOffer } from './junkRules.js';

export function junkPart(g, S) {
  const [id, pile] = Object.entries(JUNK_PILES).find(([, p]) => p.map === S.id) ?? [];
  if (!pile) return null;
  const thing = { kind: JUNK_KIND, i: id, x: pile.x, z: pile.z, r: pile.r };
  return {
    id: 'junk', things: () => [thing],
    offers: { [JUNK_KIND]: junkOffer }, acts: { [JUNK_KIND]: (game, site, o) => dig(game, o.i) },
    block(p, from, radius) {
      const dx = p.x - pile.x, dz = p.z - pile.z, d = Math.hypot(dx, dz) || 1e-6, r = pile.solid + radius;
      if (d < r) { p.x = pile.x + dx / d * r; p.z = pile.z + dz / d * r; }
    },
    view: (m) => import('./junkView.js').then((v) => v.createJunkView(m, id, pile)),
  };
}
