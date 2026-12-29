// wardrobe.js — การ์ดเปลี่ยนชุด : เลือกชุดจาก OUTFIT แล้วตัวเราเปลี่ยนทันที · จำชุดไว้ใน g.outfit
// ของติดตัว (เป้ แว่น เข็มขัด ชะแลง) ถอด/ใส่ทีละชิ้น · จำไว้ใน g.gearOff = { ชิ้น: true } (เซฟเก่าไม่มีช่องนี้ = ใส่ครบ)
import { OUTFIT } from './config.js';
import { GEAR } from './configGear.js';
import { CH1_PAGE } from './ch1/configSites.js';
import { gearName, hiddenGear, packOf, wearable } from './ch1/gearRules.js';
import { isChapter } from './ch1/mode.js';

const T = GEAR.text;
/** แถวของของติดตัวหนึ่งชิ้น : ชิ้นที่เกาะเป้กดไม่ได้ตอนถอดเป้ */
function gearRow(id, g, off) {
  const blocked = GEAR.needs[id] && off[GEAR.needs[id]];
  return { label: gearName(id, g), sub: blocked ? T.needPack : off[id] ? T.off : T.on, ok: !blocked };
}
/** ตอนเริ่มแผนที่ : ให้ตัวเราถอด/ใส่ตามที่จำไว้ · บทที่ 1 ซ่อนชิ้นที่ยังไม่มี */
export const dressGear = (hero, g) => hero.setGear?.(hiddenGear(g), packOf(g));

/** บทที่ 1 มีแค่ชุดที่ใส่มา และเห็นเฉพาะของที่มีแล้ว */
export function wardrobe(hud, hero, g) {
  const ids = isChapter(g) ? [] : Object.keys(OUTFIT), wear = wearable(g), off = g.gearOff ??= {};
  const rows = ids.map((id) => ({ label: OUTFIT[id].name + (id === hero.outfit ? ' · ใส่อยู่' : ''), sub: OUTFIT[id].note, ok: id !== hero.outfit }));
  rows.push(...wear.map((id) => gearRow(id, g, off)));
  hud.choose(ids.length ? 'เปลี่ยนชุด' : CH1_PAGE.gear, rows, (i) => {
    if (i < ids.length) { hero.wear(ids[i]); g.outfit = ids[i]; return; }
    const id = wear[i - ids.length];
    if (off[id]) delete off[id]; else off[id] = true;
    dressGear(hero, g); wardrobe(hud, hero, g);                // ถอด/ใส่แล้วเปิดการ์ดค้างไว้ กดชิ้นถัดไปได้เลย
  });
}
