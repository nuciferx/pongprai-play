// configPack.js — ตารางในเป้และของที่วางบนพื้น : ของแต่ละอย่างกินกี่ช่อง ซ้อนได้กี่ชิ้น และข้อความของหน้าเก็บของ
// 1 ช่องราว 10 ซม. · ของยาวเกินเป้มัดไว้ข้างเป้ (outside) ไม่กินช่อง
import { BAG_CARD, CRAFT_CARD, MAP_CARD } from '../ch1/configKeys.js';
import { itemArt } from '../itemArt.js';
import { ME_CARD } from './configPlay.js';
import { tuned } from '../tune.js';

export const PACK = Object.freeze({ w: 6, h: 6 });
/** ผ้าที่วางของบนพื้น : กว้างกี่ช่อง สูงอย่างน้อยกี่ช่อง */
export const GROUND = Object.freeze({ w: 5, least: 3, most: 60 });
/** [กว้าง, สูง, ซ้อนได้กี่ชิ้นต่อกอง] */
export const SHAPE = tuned('PACK_SHAPE', {
  twig: [3, 1, 5], stone: [1, 1, 1], fiber: [2, 1, 6], resin: [1, 1, 3], torch: [4, 1, 2], scrap: [2, 1, 2], blade: [5, 1, 1], cloth: [2, 1, 3], rope: [2, 1, 3],
  rubber: [2, 2, 1], copper_wire: [1, 1, 2], plank: [6, 1, 2], pipe: [4, 1, 1], valve: [1, 1, 1], crank: [3, 1, 1], belt: [2, 1, 2], gear: [2, 2, 1], alternator: [2, 2, 1],
  rabbit: [3, 2, 1], fish: [3, 1, 2], fishGrill: [3, 1, 2], hide: [3, 2, 2], feather: [2, 1, 10], meat: [1, 1, 2], meatGrill: [1, 1, 2], ration: [1, 1, 2],
  mushroom: [1, 1, 4], mushGrill: [1, 1, 4], herb: [1, 1, 5], bean: [1, 1, 6], tuber: [1, 1, 2], tuberBake: [1, 1, 2], orange: [1, 1, 2], beanSeed: [1, 1, 20], tuberSeed: [1, 1, 4],
  match: [1, 1, 99], jacket: [3, 2, 1], army: [3, 2, 1], denim: [3, 2, 1], hoodie: [3, 2, 1], jeans: [3, 2, 1], shirt: [3, 2, 1], trousers: [3, 2, 1], boots: [3, 2, 1], cap: [2, 1, 1], brim: [2, 2, 1], beanie: [2, 2, 1], sleepbag: [4, 2, 1],
  ammo_pistol: [1, 1, 24], ammo_shell: [1, 1, 10], arrow: [5, 1, 8], bolt: [3, 1, 8],
  other: [2, 1, 1],
});
/** มัดข้างเป้ได้สูงสุดกี่ท่อน */
export const OUTSIDE = tuned('PACK_OUTSIDE', { wood: 6, pole: 3 });

/** แถบสลับหน้าบนสุดของหน้าเป้กับหน้าทำของ */
export const PAGES = Object.freeze([
  { id: BAG_CARD, name: 'ในเป้', icon: 'ui/hudicon/bag.png', key: 'Tab' }, { id: CRAFT_CARD, name: 'ทำของ', icon: 'ui/hudicon/craft.png', key: 'K' },
  { id: ME_CARD, name: 'ตัวเรา', icon: 'ui/hudicon/dress.png', key: '' }, { id: MAP_CARD, name: 'แผนที่', icon: itemArt('map'), key: 'M' },
].map(Object.freeze));
export const PAGE_TEXT = Object.freeze({ close: 'ปิด' });

export const LOOT_EVENT = 'loot', PILE_KIND = 'drop', PILE_LABEL = 'ดูของที่วางไว้';
/** ของพิเศษในกองเขียนเป็น ชนิด:ชื่อ · ไม้ขีดใช้ชื่อ match */
export const WEAR_KEY = 'wear:', TOOL_KEY = 'tool:';
/** กองห่างกันไม่เกินนี้รวมเป็นกองเดียว · quiet = กองหญ้าที่ฟันต่อเนื่อง · ahead = วางห่างตัวไปทางของที่ทำ */
export const PILE = Object.freeze({ join: 1.3, quiet: 2.4, ahead: 0.42 });
export const LOOT_TEXT = Object.freeze({
  found: Object.freeze({ junkDig: 'คุ้ยเจอ', butcherField: 'ชำแหละได้', bushCut: 'ตัดได้', poleCut: 'ตัดได้', placeTake: 'รื้อได้' }), ground: 'บนพื้นใกล้มือ', bare: 'พื้นว่าง ลากของมาวางได้',
  pack: 'ในเป้', straps: 'มัดข้างเป้', over: 'ล้นเป้', take: 'เก็บ', eat: 'กิน', wear: 'ใส่', put: 'วางลง', all: 'เก็บทั้งหมด', turn: 'หมุน', tidy: 'จัดให้', noTurn: 'ตรงนี้ไม่มีที่ให้หมุน',
  full: 'เป้ไม่มีที่ว่างพอ', strapsFull: 'มัดข้างเป้เต็มแล้ว', some: (n) => `เก็บได้ ${n} ชิ้น ที่เหลือใส่ไม่ลง`, filled: 'อิ่มเต็มที่แล้ว', kg: (n) => `${n} กก.`,
});
