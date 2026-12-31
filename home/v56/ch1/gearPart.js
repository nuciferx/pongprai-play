// gearPart.js — ชิ้นส่วนของบนตัว : ได้หรือเสียเครื่องมือ หรือค้นเจอเสื้อผ้าระหว่างเล่น แล้วของขึ้นตัวทันที
import { dressGear } from '../wardrobe.js';

const has = (table) => Object.keys(table ?? {}).filter((id) => table[id]).sort().join();
const ownKey = (g) => `${has(g.tools)}|${has(g.wear)}`;
export const gearPart = (g) => ({
  id: 'gear',
  view(m) {
    let shown = ownKey(g);
    return { update() { const now = ownKey(g); if (now !== shown) { shown = now; dressGear(m.hero, g); } } };
  },
});
