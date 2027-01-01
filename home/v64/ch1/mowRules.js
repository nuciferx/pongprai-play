// mowRules.js — กติกาฟันหญ้าสูงด้วยมีดยาว : ได้หญ้าแห้ง หญ้าตรงนั้นเตี้ยลง (ซ่อนตัวไม่ได้) จนขึ้นใหม่ สัตว์ใกล้ตกใจ · ตรรกะล้วน
// g.sites[แผนที่].mown = { [รหัสช่องหญ้า]: วันที่ฟัน } · mowTold = เคยหยิบมาถือให้ครั้งแรกแล้ว
import { bladeWork, useBlade } from './mendRules.js';
import { add, gain, say } from '../bag.js';
import { MACHETE, MACHETE_TOOL, MOW, MOW_KIND, MOW_TEXT } from './configMow.js';
import { cutCell, growCell, tallCells, touchField } from './fieldEdit.js';
import { heldId } from './huntRules.js';
import { dayOf, hasTool } from './mode.js';

const FIBER = 'fiber';
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** → { near(), offer(), cut(at), step(at) } ของแผนที่ที่มีผังหญ้า (S.field) · at = จุดที่ยืนจากก้าวล่าสุด */
export function createMow(g, S) {
  const site = g.sites[S.id], cells = tallCells(S);
  let here = null, day = null;
  if (!site.mown || typeof site.mown !== 'object') site.mown = {};
  for (const id of Object.keys(site.mown)) { const c = cells.get(+id); if (c) cutCell(c, MOW.stub); else delete site.mown[id]; }
  /** เช้าวันใหม่ : หญ้าที่ครบวันขึ้นคืน */
  function regrow() {
    if (day === dayOf(g)) return;
    day = dayOf(g); let n = 0;
    for (const [id, cutDay] of Object.entries(site.mown)) if (day - cutDay >= MOW.days) { growCell(cells.get(+id)); delete site.mown[id]; n++; }
    if (n) touchField(S);
  }
  const holding = () => hasTool(g, MACHETE) && heldId(g, site.huntV2?.weapon) === MACHETE;
  /** หญ้าสูงช่องใกล้สุดที่เอื้อมถึง */
  function near() {
    if (!here || g.ride || !holding()) return null;
    let best = null, far = MOW.reach;
    S.field.each(here, MOW.reach, (c) => { const d = c.cover ? gap(c, here) : Infinity; if (d < far) { best = c; far = d; } });
    return best;
  }
  /** ฟันไปทางจุด to : ทุกช่องในวงหน้าตัวเรา */
  function cut(to) {
    if (!holding() || !here) return [];
    const d = gap(to, here) || 1, k = Math.min(MOW.ahead, d) / d, mid = { x: here.x + (to.x - here.x) * k, z: here.z + (to.z - here.z) * k }, hit = [];
    S.field.each(mid, MOW.radius, (c) => { if (c.cover && gap(c, mid) <= MOW.radius) hit.push(c); });
    if (!hit.length) return [];
    for (const c of hit) { cutCell(c, MOW.stub); site.mown[c.id] = dayOf(g); }
    touchField(S); S.startle?.(mid);
    const n = Math.max(1, Math.min(MOW.most, Math.round(hit.length / MOW.per)));
    useBlade(g, MACHETE);
    add(g, FIBER, n);
    return [{ type: MOW_KIND, x: mid.x, z: mid.z, sound: 'cut' }, gain(FIBER, n)];
  }
  /** มีมีดยาวเข้าทุ่งครั้งแรก : หยิบมาถือให้ */
  function firstHold() {
    if (site.mowTold || !site.huntV2 || !hasTool(g, MACHETE)) return [];
    site.mowTold = true; site.huntV2.weapon = MACHETE;
    return [say(MOW_TEXT.first)];
  }
  regrow();
  return {
    near, cut,
    offer: () => ({ label: MOW_TEXT.act, anim: 'reap', tool: MACHETE_TOOL, ms: bladeWork(g, MACHETE, MOW).ms, hint: MOW_TEXT.hint }),
    step(at) { here = { x: at.x, z: at.z }; regrow(); return firstHold(); },
  };
}
