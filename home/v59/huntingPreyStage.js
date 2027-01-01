// huntingPreyStage.js — จัดฉากให้เห็นขั้น 2 ในเบราว์เซอร์ (เครื่องมือผู้พัฒนา ไม่ใช่กติกาเกม) : __home.rules.stage(ชื่อ, __home.hero)
// ฉาก : howl = หมาป่าตัวเดียวเห็นคน → หอนเรียกพวก · deer = หมาป่าล้อมล่ากวางฝูง E · boar = หมาป่า 3 ตัวล้อมหมูป่า B1 (ผลตามจังหวะ) · eat = ซากกวางที่เพิ่งล้ม หมาป่ากำลังไปกิน
// ใส่ hero (อ็อบเจกต์ { x, z }) = ย้ายคนไปจุดดูที่ปลอดภัย (ในกรอบกลางห่างฉาก ≥ 14) · คืน { name, at, hero, note } · ไม่สุ่ม · ไม่เปลี่ยนเซฟนอกสัตว์/ซากที่จัด
import { HSTATE as HS } from './configHunt7.js';
import { BSTATE as BS } from './configRoam.js';
import { killPrey, hxOf, startMeal } from './huntingPreyFight.js';

const MIN = { dawn: 6 * 60 + 10, dusk: 17 * 60 + 5 };
const polar = (c, th, r) => ({ x: c.x + Math.sin(th) * r, z: c.z + Math.cos(th) * r });
const put = (a, p, over = {}) => Object.assign(a, { x: p.x, z: p.z, path: [], t: 0, speed: 0, ...over });
const ring = (a, p, over) => put(a, p, { state: BS.feed, sub: 'graze', fed: false, ...over });

/** เคลียร์สถานะล่าในหน่วยความจำ (เซสชัน คูลดาวน์ ซากกิน) แล้วตั้งเวลา */
function reset(w, min) {
  w.hx = null; w.v.hunt.kills = 0; w.v.hunt.lost = 0; w.g.min = min; w.openT = 1000;
  for (const sp of w.specs) { w.byId.get(sp.id).loan = null; if (sp.def.threat === 'wolf') w.v.animals[sp.id].fed = false; }
}
const SCENES = {
  howl(w) {
    reset(w, MIN.dawn); const W0 = w.v.animals.W0; ring(W0, { x: 33, z: -33 });
    return { at: W0, hero: { x: W0.x - 9, z: W0.z + 3 }, note: 'หมาป่า W0 ตัวเดียวเห็นคนในไม่กี่วินาที → หยุดหอน 2 วิ → W1 W2 วิ่งมา · อยู่ที่นี่ ≥ 12 วิ' };
  },
  deer(w) {
    reset(w, MIN.dawn); const A = w.v.animals, c = A.E0;
    ['W0', 'W1'].forEach((id, i) => ring(A[id], polar(c, 1.2 + i * 0.9, 14 + i)));
    A.W2.fed = true;
    return { at: c, hero: { x: c.x + 4, z: c.z + 17 }, note: 'W0 W1 หอนแล้วล้อมกวางฝูง E · ล้ม 2 งับ · กินซาก 25 วิ (อาจรอดถ้าเข้าที่หลบ) · ยืนในกรอบกลางดูได้' };
  },
  boar(w) {
    reset(w, MIN.dusk); const A = w.v.animals, c = { x: 18, z: 31 };
    A.B0.state = BS.taken; ring(A.B1, c);
    ['W0', 'W1', 'W2'].forEach((id, i) => ring(A[id], polar(c, 0.9 + i * 2.1, 7)));
    return { at: c, hero: { x: c.x - 4, z: c.z - 24 }, note: 'หมาป่า 3 ตัวล้อมหมูป่า B1 · หมูป่าขู่-พุ่งขวิดหมาป่า (wound) · ผลตามจังหวะ ลองจัดฉากซ้ำได้' };
  },
  eat(w) {
    reset(w, MIN.dawn); const A = w.v.animals, hx = hxOf(w), ev = [], prey = A.E0;
    ['W0', 'W1'].forEach((id, i) => ring(A[id], polar(prey, 1 + i * 2.5, 3)));
    const d = killPrey(w, hx, A.W0, prey, ev);
    for (const id of ['W0', 'W1']) { startMeal(w, hx, A[id], d); Object.assign(A[id], { state: HS.join, speed: 0, path: [] }); }
    return { at: prey, hero: { x: prey.x + 4, z: prey.z + 17 }, note: 'ซากกวางเพิ่งล้ม (by wolf) · หมาป่ากินอยู่ 25 วิ เหลือ meat 1 + หนัง · เดินเข้า ≤ 4 = หมาป่าหันมาขู่ ถอยพ้น 7 = กลับไปกิน' };
  },
};
export const STAGES = Object.keys(SCENES);
/** จัดฉาก name ตามตัวโลก w · hero (ถ้าใส่) ถูกย้ายไปจุดดู */
export function stage(w, name, hero = null) {
  const make = SCENES[name];
  if (!make) throw new Error(`ไม่มีฉาก "${name}" (ใช้ได้: ${STAGES.join(', ')})`);
  const out = make(w);
  if (hero) { hero.x = out.hero.x; hero.z = out.hero.z; w.hero = { x: hero.x, z: hero.z }; }
  return { name, at: { x: out.at.x, z: out.at.z }, hero: out.hero, note: out.note };
}
