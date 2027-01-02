// configEquip.js — หน้าตัวเรากับกระเป๋า : ช่องบนตัว ของในมือ และข้อความ · เพิ่มหมวก ถุงมือ เสื้อ รองเท้า = ใส่ชื่อชิ้นใน pieces ของช่องนั้น
import { itemArt } from '../itemArt.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_GEAR } from './configKnife.js';
import { SLEEPBAG_GEAR } from './configHang.js';
import { MACHETE, MACHETE_GEAR } from './configMow.js';
import { CLUB, CLUB_GEAR } from './configClub.js';
import { WEAPONS } from '../configWeapons.js';
import { GUN_IDS, GUN_TEXT } from '../guns/configGuns.js';
import { THROW_ID } from './configThrow.js';

/** pieces = ชิ้นที่ถอด/ใส่ได้ (คีย์เดียวกับ g.gearOff) · body = ส่วนที่ติดมากับตัวละคร ยังถอดไม่ได้ · side = ฝั่งบนหน้าจอ */
export const EQUIP_SLOTS = Object.freeze([
  { id: 'head', name: 'หมวก', icon: 'hat', side: 'left', pieces: ['cap', 'brim', 'beanie'], cloth: true },
  { id: 'body', name: 'เสื้อผ้า', icon: 'coat', side: 'left', pieces: ['jacket', 'hoodie', 'army', 'denim', 'shirt'], cloth: true },
  { id: 'legs', name: 'กางเกง', icon: 'trousers', side: 'left', pieces: ['trousers', 'jeans'], cloth: true },
  { id: 'gloves', name: 'ถุงมือ', icon: 'gloves', side: 'left', pieces: [] },
  { id: 'back', name: 'หลัง', icon: 'pack', side: 'right', pieces: ['pack'] },
  { id: 'packside', name: 'มัดกับเป้', icon: 'side', side: 'right', pieces: ['pack_tool', MACHETE_GEAR, SLEEPBAG_GEAR] },
  { id: 'belt', name: 'เอว', icon: 'belt', side: 'right', pieces: ['belt_tools', KNIFE_GEAR, CLUB_GEAR] },
  { id: 'feet', name: 'รองเท้า', icon: 'boots', side: 'right', pieces: ['boots'], cloth: true },
].map(Object.freeze));
export const HAND_SLOT = Object.freeze({ left: 'handL', right: 'handR' });
/** ของที่ถือค้างไว้ได้ทุกแผนที่ · อย่างอื่นถือได้เฉพาะในทุ่งล่าสัตว์ */
export const HOLD_ANYWHERE = Object.freeze([KNIFE, MACHETE, CLUB]);
/** ของในมือ → ชื่อกับรูป (ui/eq/ = รูปวาดเส้น · itemArt = รูปปั้นเดียวกับในกระเป๋า) */
export const HAND_ITEM = Object.freeze({
  spear: { name: WEAPONS.spear.label, icon: itemArt('spear') }, axe: { name: WEAPONS.axe.label, icon: itemArt('axe') }, sickle: { name: WEAPONS.sickle.label, icon: 'ui/eq/sickle.svg' },
  [THROW_ID]: { name: WEAPONS[THROW_ID].label, icon: itemArt('stone') }, [KNIFE]: { name: 'มีด', icon: itemArt('knife') }, [MACHETE]: { name: 'มีดยาว', icon: itemArt('machete') }, [CLUB]: { name: WEAPONS[CLUB].label, icon: itemArt('club') },
  ...Object.fromEntries(GUN_IDS.map((id) => [id, { name: GUN_TEXT.names[id], icon: itemArt(id) }])),
});
/** ของในมือ → ชิ้นบนตัวที่ว่างไปตอนถือ */
export const HAND_GEAR = Object.freeze({ [KNIFE]: KNIFE_GEAR, [MACHETE]: MACHETE_GEAR, [CLUB]: CLUB_GEAR });
export const HAND_ICON = 'ui/eq/hand.svg';
export const slotIcon = (id) => `ui/eq/${id}.svg`;
export const EQUIP_TEXT = Object.freeze({
  title: 'ตัวเรา', worn: 'บนตัว', turn: 'ลากเพื่อหมุนดูรอบตัว', left: 'มือซ้าย', right: 'มือขวา',
  empty: 'ว่าง', off: 'ถอดไว้', on: 'ใส่อยู่', take: 'ถอด', wear: 'ใส่', needPack: 'ต้องสะพายกระเป๋าก่อน', free: 'มือเปล่า', inHand: 'อยู่ในมือ', busy: 'รอให้มือว่างก่อน',
  noItem: 'ยังไม่มีของสำหรับช่องนี้', fixed: 'ใส่มากับตัว ถอดไม่ได้', noHand: 'ยังไม่มีของให้ถือ', tone: 'สีเป้',
  rightNote: 'เครื่องมืออื่นหยิบมาใช้เองตอนทำงาน', field: (names) => `${names} ถือได้ในทุ่งล่าสัตว์`,
});
/** ภาพตัวเราในหน้านี้ : ขนาด (พิกเซลจอ) กล้อง และแสง */
export const FIGURE = Object.freeze({ w: 230, h: 330, fov: 24, dist: 2.02, aim: 0.42, up: 0.3, yaw: 0.45, drag: 0.012, every: 1 / 24, back: '#f3dfb4', sun: '#fff0d2', sunK: 2.6, sky: '#dcecff', ground: '#8a7350', skyK: 1.7 });
