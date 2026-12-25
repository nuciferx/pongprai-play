// throwPart.js — ชิ้นส่วนปาหินในทุ่งล่า : หินบนพื้นที่เก็บคืนได้ และภาพ (การง้างกับการปาอยู่ในกติกาของทุ่ง huntingRules.js)
import { has } from '../bag.js';
import { HUNT } from '../configHunting.js';
import { FOOD_IDS, THROW_KIND, THROW_WORK } from './configThrow.js';
import { pickThrown, thrownOffer, thrownOn } from './throwRules.js';

export function throwPart(g, S) {
  if (S.id !== HUNT.id) return null;
  const box = () => g.sites[S.id];
  /** หินที่ตกทับซาก : ซากได้ปุ่มก่อน */
  const free = (p) => !(box().huntV2?.drops ?? []).some((d) => d.animalId && Math.hypot(d.x - p.x, d.z - p.z) <= THROW_WORK.under);
  return {
    id: 'throw',
    things: () => thrownOn(box()).filter(free).map((p) => ({ kind: THROW_KIND, i: p.id, x: p.x, z: p.z, r: THROW_WORK.r })),
    offers: { [THROW_KIND]: (game, id) => thrownOffer(game, box(), id) },
    acts: { [THROW_KIND]: (game, site, o) => pickThrown(game, box(), o.i) },
    step(game) { if (!box().fed && FOOD_IDS.some((id) => has(game, id) > 0)) box().fed = 1; return []; },
    view: (m) => import('./throwView.js').then((x) => x.createThrowView(m)),
  };
}
