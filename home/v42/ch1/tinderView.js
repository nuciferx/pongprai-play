// tinderView.js — ภาพกิ่งไม้และหญ้าแห้งริมทาง : โมเดลปั้นชุดเดียวกับของป่า (itemLayer.js) · เก็บแล้วลอยเข้าเป้ วันใหม่มีอีก
import { createItemLayer, workOn } from '../itemLayer.js';
import { FUEL } from './configFire.js';
import { TINDER_KIND, TINDER_SPOTS } from './configTinder.js';
import { tinderAt } from './tinderRules.js';

export async function createTinderView({ v, g, S, hero }) {
  const layer = await createItemLayer(v, S.height, TINDER_SPOTS[S.id].map((p, i) => ({ look: p.item === FUEL ? 'twigs' : 'straw', x: p.x, z: p.z, i })));
  if (!layer) return null;
  let shown = null;
  return {
    update(dt, t) {
      const left = tinderAt(g, S.id).map((p) => p.i), key = left.join();
      if (key !== shown) { shown = key; layer.show((i) => left.includes(i)); }
      layer.update(dt, t, hero.at, workOn(hero, TINDER_KIND));
    },
  };
}
