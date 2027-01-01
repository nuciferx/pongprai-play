// configFoe.js — คนเฝ้าลังข้างซากรถ (ลิงก์ ?fight=1) : ที่ตั้ง นิสัย จังหวะสู้ แรงของอาวุธประชิดต่อคน ท่า ปุ่ม และคำพูด · กติกาอยู่ใน foeRules.js · ภาพอยู่ใน foeView.js
// ระยะเป็นหน่วยเกม (1 ม. = 0.46) · เวลาเป็นวินาที · มุมเป็นองศา
import { tuned } from '../tune.js';
import { CLUB, CLUB_CLIP, CLUB_TOOL } from './configClub.js';

export const FOE_ID = 'foe', CRATE_KIND = 'foeCrate', BARE_ARM = 'bare', BRAWL = 'brawl';
/** ลังอยู่ริมทางข้างซากรถ (รถ = JUNK_PILES.car) · post = จุดที่เขายืนงัด · out = ทางหนีที่เลือกได้ */
export const FOE_SPOT = Object.freeze({
  crate: Object.freeze({ x: -29.35, z: 1.95, yaw: 0.35, r: 0.25, solid: 0.2, clear: 0.35 }),
  post: Object.freeze({ x: -29, z: 2.1 }),
  out: Object.freeze([[-20, -14], [-22, 16], [-36, 18], [-38, -16], [-12, 0]].map(([x, z]) => Object.freeze({ x, z }))),
});
/** ของในลัง */
export const CRATE = Object.freeze({ bag: Object.freeze({ ration: 3, tuber: 3, cloth: 1 }), ms: 2600, anim: 'gather' });

export const FOE = tuned('FOE', {
  life: 100,
  see: 4.4, seeLow: 1.3, hear: 5.6,            // เห็นคนยืน · เห็นคนย่องในพง · ได้ยินคนวิ่ง
  look: 0.9, warnAt: 3.2, barAt: 1.75,         // หันมาดูก่อนกี่วินาที · เข้าใกล้ลังเท่านี้ = เตือน / มายืนขวาง
  leave: 5.2, calm: 3,                         // ถอยเกินนี้ครบกี่วินาทีเขาเลิกสนใจ
  crowd: 0.55, patience: 2.4,                  // ยืนชิดตัวเขานานเท่านี้โดนผลัก
  leash: 3.9,                                  // ไม่ไล่ไกลจากลังเกินนี้
  step: 0.5, back: 0.4, run: 2.05, rush: 1.25,            // ความเร็ว
  turn: 5.5,
  swing: { from: 0.72, reach: 0.9, arc: 90, aim: 0.34, hit: 0.5, end: 1.2, energy: 8 },   // aim = หันตามเราได้ถึงวินาทีนี้ หลังจากนั้นทิศตายตัว
  shove: { from: 0.55, reach: 0.72, hit: 0.32, end: 0.85 },
  rest: { back: 0.8, min: 0.5, more: 1.1 },    // ตีแล้วถอยตั้งหลัก แล้วรอก่อนเข้าใหม่
  poise: 1.7,                                  // โดนแล้วเซหนึ่งครั้ง ครั้งต่อไปในช่วงนี้ไม่เซ (ตีรัวให้ขยับไม่ได้ไม่ได้)
  quit: 45, yieldAt: 28, beg: 4.5,             // ชีวิตเหลือเท่านี้หนี / ยอมแพ้ · ยกมือค้างนานสุดแล้วเดินหนี
  gun: { far: 12, near: 2.6, arc: 24, see: 0.45 },        // เล็งปืนใส่ : ไกล = หนี ใกล้ = ยอมแพ้ · see = โดนเล็งนานเท่านี้ถึงรู้ตัว
  noise: 9,                                    // เสียงปืนดังไกลเท่านี้เขาหนี
  gone: 11,                                    // ไกลจากเราเท่านี้ตอนหนี = หายไป
  shot: { spear: 40, pistol: 46, shotgun: 36, bow: 52, crossbow: 42 },   // อาวุธยิงและหอกที่พุ่ง : ชีวิตที่เสียต่อแรง 1 (ลูกซองใกล้ ๆ โดนหลายเม็ด)
  limp: 0.95,                                  // ความเร็วหนีเมื่อแผลลึกหรือเจ็บหนัก
  bold: 4.5, dare: 3.2,                        // ไกเปล่าในระยะ dare : เขารู้ว่ากระสุนหมด ไม่กลัวปืนกี่วินาที
});
export const FOE_BODY = Object.freeze({ kind: 'man', radius: 0.15, hit: 0.3, soft: 0.6, size: Object.freeze({ h: 0.8 }) });

/** อาวุธประชิดของเราต่อคน : life ชีวิตที่เสีย · level แผล (0 ช้ำ) · stun เซกี่วินาที · cost แรงของเรา · clips ท่าสลับกัน · tool ชื่อเครื่องมือที่ต้องโชว์ในมือ */
const arm = (life, level, range, arc, stun, cost, clips, sound, tool = null) => Object.freeze({ life, level, range, arc, stun, cost, clips: Object.freeze(clips), sound, tool });
export const ARMS = Object.freeze({
  [BARE_ARM]: arm(9, 0, 0.66, 80, 0.45, 3, ['punchRight', 'punchLeft'], 'punch'),
  knife: arm(16, 1, 0.74, 70, 0.5, 4, ['stab'], 'flesh', 'tool_knife'),
  machete: arm(24, 1, 0.86, 100, 0.6, 6, ['slash'], 'flesh', 'tool_machete'),
  spear: arm(35, 2, 1.3, 60, 0.6, 7, ['thrust'], 'flesh'),
  axe: arm(30, 2, 0.95, 70, 0.75, 7, ['chop'], 'flesh'),
  [CLUB]: arm(22, 0, 0.98, 110, 0.85, 5, CLUB_CLIP.cuts, 'clubbed', CLUB_TOOL),
  sickle: arm(14, 1, 0.86, 110, 0.45, 4, ['slash'], 'flesh'),
});
/** กันกับหลบของเรา : from–to = ช่วงที่กันได้หลังกด · arc = กันได้เฉพาะด้านหน้า · bare/armed = ผู้ตีเสียหลักกี่วินาทีเมื่อกันด้วยแขน/ของในมือ */
export const GUARD = tuned('GUARD', { from: 0.04, to: 0.56, arc: 130, cost: 4, bare: 0.5, armed: 0.95, dodge: { dist: 0.58, secs: 0.3, cost: 6, wait: 0.55 } });
/** แรงผลักตัวเราเทียบกับหมูป่าชน */
export const NUDGE = Object.freeze({ club: 0.35, shove: 0.55, braced: 0.15 });
/** ตั้งการ์ด : เขาเอาเรื่องและอยู่ใกล้เท่านี้ · lock = หันตามเขาเองในระยะ · aid = ตอนตีหันหาเขาในระยะ */
export const FIGHT_VIEW = Object.freeze({ hot: 3.4, lock: 2.4, aid: 1.6, near: 1.5, tired: 0.5, tell: 2.2, calm: 0.9 });

export const FOE_CLIP = Object.freeze({
  work: 'foePry', look: 'idle', warn: 'foeWarn', stand: 'foeStand', step: 'foeStep', back: 'foeBack', swing: 'foeSwing', shove: 'foeShove', stun: 'foeStagger', left: 'foeHitLeft', right: 'foeHitRight', front: 'foeStagger', rear: 'foeStagger', yield: 'foeYield', dead: 'foeDead', shot: 'foeShot', fell: 'foeDeadFwd', limp: 'foeLimp',
});
export const HERO_CLIP = Object.freeze({ stand: 'fightStand', guard: 'guard', dodge: 'stepBack' });
/** ถือไม้ท่อน : ยืนการ์ดและกันคนละท่า */
export const clipOf = (kind, armed) => (armed === CLUB ? CLUB_CLIP[kind] : null) ?? HERO_CLIP[kind];
/** club = ท่อนไม้ในมือเขา (เมตร) · skin = ชาวเร่ร่อนโค้ตยาว (design/vagrants/v1_coat.png) */
export const FOE_VIEW = Object.freeze({
  skin: '../hero_skinV1.json', outfit: 'default', active: 16, fade: 0.2, tilt: 14,
  club: Object.freeze({ len: 0.78, top: 0.032, grip: 0.02, hold: 0.14, color: '#5B4635' }),
  crate: Object.freeze({ file: '../marketkit/market_items.glb', node: 'crate_a', scale: 0.53, top: 0.394, dark: '#1B1611', wood: '#6E5842' }),   // เปิดแล้ว = ปากลังดำกับไม้ฝาสองแผ่นพาดข้างลัง
  drop: Object.freeze({ yield: 0.27, dead: 0.5 }),   // ไม้หลุดมือกี่วินาทีหลังเริ่มท่า
  settle: 0.22, rate: 2,                             // ท่าก้าวกับยืนสลับกันเร็วสุด · เร่งท่าก้าวได้สุดกี่เท่า
  pool: Object.freeze({ r: 0.24, secs: 5 }), splash: 6, size: 0.45, step: 0.42,
});
/** ประโยคละหนึ่งเหตุการณ์ : สลับไปเรื่อย ๆ */
export const FOE_TEXT = Object.freeze({
  crate: 'เปิดลัง', crateName: 'ลังเสบียง', halt: 'ปล่อยมือจากลัง', strike: 'ตี',
  who: Object.freeze(['“ใครน่ะ… อยู่ตรงนั้นแหละ”']),
  warn: Object.freeze(['“ซากรถอยากค้นก็ค้นไป ลังนี้ขอเถอะ มีคนรออยู่”', '“บอกแล้วไง ลังนี้ไม่ให้”']),
  again: Object.freeze(['“กลับมาอีกแล้วเหรอ ถอยไป”']),
  bar: Object.freeze(['“อย่าเข้ามาใกล้กว่านี้”']),
  shove: Object.freeze(['“ถอยไป!”']),
  mad: Object.freeze(['“ก็ได้ งั้นอย่าหาว่าไม่เตือน”']),
  calm: Object.freeze(['“ไปได้ก็ดี…”']),
  quit: Object.freeze(['“พอแล้ว เอาไปเลย!”']),
  beg: Object.freeze(['“ยอมแล้ว อย่าทำอะไรเลย”']),
  empty: Object.freeze(['“กระสุนหมดแล้วนี่!”']),
  hurt: Object.freeze(['“โอ๊ย… พอแล้ว!”']),
  spared: Object.freeze(['“…ขอบใจ”']),
  keysMouse: 'X หรือคลิกซ้าย ตี · C กัน · V ถอยหลบ', keysTouch: 'ปุ่มใหญ่ตี โล่กัน ลูกศรถอยหลบ · วิ่งหนีก็ได้',
  guard: 'กัน', dodge: 'ถอยหลบ',
});
