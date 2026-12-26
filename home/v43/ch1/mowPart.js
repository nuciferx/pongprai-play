// mowPart.js — ชิ้นส่วนฟันหญ้าสูง : ใช้บนแผนที่ที่มีผังหญ้า (S.field) และมีหญ้าสูงให้ฟัน
import { MACHETE_VIEW as VIEW, MOW_KIND } from './configMow.js';
import { createMow } from './mowRules.js';

export function mowPart(g, S) {
  if (!S.field || S.field.plain) return null;
  const mow = createMow(g, S);
  return {
    id: 'mow',
    things() { const c = mow.near(); return c ? [{ kind: MOW_KIND, i: c.id, x: c.x, z: c.z, r: 0 }] : []; },
    offers: { [MOW_KIND]: mow.offer }, acts: { [MOW_KIND]: (game, site, o) => mow.cut(o.at) },
    step: (game, site, at) => mow.step(at),
    view: (m) => ({ event(e) { if (e.type === MOW_KIND) m.v.burst({ x: e.x, y: m.foot(e.x, e.z) + 0.2, z: e.z }, VIEW.leaf, VIEW.leaves); } }),
  };
}
