// gearPart.js — ชิ้นส่วนของบนตัว : ได้หรือเสียเครื่องมือระหว่างเล่นแล้วของขึ้นตัวทันที
import { dressGear } from '../wardrobe.js';

const toolKey = (g) => Object.keys(g.tools).filter((id) => g.tools[id]).sort().join();
export const gearPart = (g) => ({
  id: 'gear',
  view(m) {
    let shown = toolKey(g);
    return { update() { const now = toolKey(g); if (now !== shown) { shown = now; dressGear(m.hero, g); } } };
  },
});
