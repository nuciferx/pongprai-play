// configClothes.js — เสื้อผ้าเป็นชั้นของตัวเรา : ชิ้นไหนอยู่ไฟล์ไหน ชื่อที่ผู้เล่นเห็น และถอดแล้วหนาวเร็วขึ้นเท่าไร
// โมเดล gear/wear/*.json : หัว+แจ็กเก็ต+กางเกง+บูตตัดจากตัวเดิม (tools/art/wearSplit.py) · ร่างกาย+เสื้อยืดปั้นใหม่ (tools/art/blender/hero_layers.py) · ฮู้ด+ยีนส์+หมวก (tools/art/wearCity.py) · แจ็กเก็ตทหาร (tools/art/wearArmy.py) · แจ็กเก็ตยีนส์แขนหนัง (tools/art/wearDenim.py) · หมวกปีกกว้าง+ไหมพรม (tools/art/wearHats.py)
// ถอดไว้ = g.gearOff[ชิ้น] ช่องเดียวกับของติดตัว (เซฟเก่าไม่มีคีย์ = ใส่ครบ)
import { tuned } from './tune.js';

/** slot = ช่องละชิ้นเดียว ใส่ชิ้นใหม่แล้วชิ้นเดิมหลุดเอง (ตรงกับ slot ในไฟล์โมเดล) */
export const CLOTHES = Object.freeze({
  jacket: Object.freeze({ name: 'แจ็กเก็ตช่าง', slot: 'outer' }), shirt: Object.freeze({ name: 'เสื้อยืดเก่า', slot: 'inner' }),
  trousers: Object.freeze({ name: 'กางเกงช่าง', slot: 'legs' }), boots: Object.freeze({ name: 'บูตหนัง', slot: 'feet' }),
  hoodie: Object.freeze({ name: 'เสื้อฮู้ดเทา', slot: 'outer', found: true }), jeans: Object.freeze({ name: 'กางเกงยีนส์เก่า', slot: 'legs', found: true }),
  army: Object.freeze({ name: 'แจ็กเก็ตทหารเก่า', slot: 'outer', found: true }),
  denim: Object.freeze({ name: 'แจ็กเก็ตยีนส์แขนหนัง', slot: 'outer', found: true }),
  cap: Object.freeze({ name: 'หมวกแก๊ปซีด', slot: 'head', found: true }),
  brim: Object.freeze({ name: 'หมวกปีกกว้าง', slot: 'head', found: true }), beanie: Object.freeze({ name: 'หมวกไหมพรมปะผ้า', slot: 'head', found: true }),
});
export const CLOTHES_IDS = Object.freeze(Object.keys(CLOTHES));
/** ชุดที่ใส่มาตั้งแต่เริ่มเกม · ที่เหลือ (found) ต้องค้นเจอในซากก่อน จำไว้ใน g.wear = { ชิ้น: 1 } */
export const CLOTHES_START = Object.freeze(CLOTHES_IDS.filter((id) => !CLOTHES[id].found));
/** ชุดนี้ตัดให้ผิวตัวนี้ตัวเดียว (source.glb ใน hero_skin*.json) */
export const CLOTHES_SKIN = 'pp_hero6.glb';
export const clothesFile = (name) => `./gear/wear/${name}.json`;
/** ฐานที่ถอดไม่ได้ : หัวกับมือ (head3 = หัวเดิมแต่งผมเคราดำ หน้ายิ้ม tools/art/wearFace3.py) + ตา คิ้ว ปาก (tools/art/wearEyes3.py) + ร่างกายสวมชุดชั้นใน */
export const BODY_FILES = Object.freeze(['head3', 'eyes3', 'body']);
export const CLOTHES_WARN = 'โหลดเสื้อผ้าไม่ได้ ใช้ตัวเราแบบเดิม';
/** ความอุ่นของแต่ละชิ้น · ชุดเริ่มเกมครบ = ตัวคูณ 1 (เท่าก่อนมีระบบนี้) ขาดไปเท่าไรอุ่นลดเร็วขึ้นเท่านั้นตอนกลางคืน */
export const CLOTHES_WARMTH = tuned('CLOTHES_WARMTH', { jacket: 0.5, shirt: 0.2, trousers: 0.35, boots: 0.15, hoodie: 0.35, jeans: 0.25, cap: 0.1, brim: 0.1, beanie: 0.2, army: 0.6, denim: 0.65 });
/** ใส่อุ่นแค่ไหนก็ยังหนาวไม่ต่ำกว่าตัวคูณนี้ */
export const CLOTHES_LEAST = 0.85;
export const CLOTHES_FOUND = Object.freeze({ worn: (name) => `เจอ${name} ใส่ไว้เลย`, kept: (name) => `เจอ${name} เก็บไว้แล้ว เปลี่ยนใส่ได้ในหน้าตัวเรา` });
/** คำบอกความอุ่นในหน้าตัวเรา : ตัวคูณไม่เกิน upTo ใช้คำนี้ */
export const CLOTHES_WORDS = Object.freeze([{ upTo: 1.01, text: 'กันหนาวได้ดี' }, { upTo: 1.36, text: 'พอกันหนาวได้' }, { upTo: 1.8, text: 'บางไป กลางคืนจะหนาวเร็ว' }, { upTo: Infinity, text: 'แทบไม่กันหนาว' }]);
