// clothesRules.js — เสื้อผ้า (ตรรกะล้วน) : มีชิ้นไหน ใส่ช่องละชิ้น ค้นเจอแล้วได้อะไร และกันหนาวแค่ไหน · เสื้อผ้าไม่ทำให้อุ่นขึ้นเอง
// มีแล้ว = ชุดเริ่มเกม หรือ g.wear[ชิ้น] · ถอดไว้ = g.gearOff[ชิ้น]
import { insulation } from './mendRules.js';
import { CLOTHES, CLOTHES_FOUND, CLOTHES_IDS, CLOTHES_LEAST, CLOTHES_START, CLOTHES_WARMTH, CLOTHES_WORDS } from '../configClothes.js';

export const ownsClothes = (g, id) => !CLOTHES[id].found || !!g.wear?.[id];
export const ownedClothes = (g) => CLOTHES_IDS.filter((id) => ownsClothes(g, id));
export const wornClothes = (g) => ownedClothes(g).filter((id) => !g.gearOff?.[id]);
/** ชิ้นอื่นที่ใส่อยู่ในช่องเดียวกัน */
const rivals = (g, id) => wornClothes(g).filter((x) => x !== id && CLOTHES[x].slot === CLOTHES[id]?.slot);

/** ถอด/ใส่ชิ้นหนึ่ง (เสื้อผ้าหรือของติดตัว) · ใส่เสื้อผ้าแล้วชิ้นเดิมในช่องเดียวกันถูกถอด */
export function flipGear(g, id) {
  const off = g.gearOff ??= {};
  if (!off[id]) { off[id] = true; return; }
  if (CLOTHES[id]) for (const x of rivals(g, id)) off[x] = true;
  delete off[id];
}
/** ค้นเจอเสื้อผ้า → ข้อความ | null = มีอยู่แล้ว · ช่องว่างใส่ให้เลย ไม่ว่างเก็บไว้ */
export function findClothes(g, id) {
  if (ownsClothes(g, id)) return null;
  const taken = rivals(g, id).length > 0;
  (g.wear ??= {})[id] = 1;
  if (taken) (g.gearOff ??= {})[id] = true; else if (g.gearOff) delete g.gearOff[id];
  return CLOTHES_FOUND[taken ? 'kept' : 'worn'](CLOTHES[id].name);
}

const warmth = (ids, g) => ids.reduce((sum, id) => sum + CLOTHES_WARMTH[id] * insulation(g, id), 0);
/** ตัวคูณความเร็วที่อุ่นลด : ชุดเริ่มเกมครบ = 1 */
export const clothesChill = (g) => Math.max(CLOTHES_LEAST, Math.round((1 + warmth(CLOTHES_START) - warmth(wornClothes(g), g)) * 100) / 100);
export const clothesWord = (g) => { const k = clothesChill(g); return CLOTHES_WORDS.find((w) => k <= w.upTo).text; };
