// configPlay.js — หน้าจอเล่นของบทที่ 1 : วงแหวนร่างกาย วงโคจรอาทิตย์–จันทร์ เข็มทิศ วงล้อ และข้อความ · ตัวเลขตามต้นแบบที่เจ้าของเกมรับแล้ว (UI_SPEC.md)
import { itemArt } from '../itemArt.js';

/** วงแหวน 4 วงล่างกลาง · tone = สีปกติ · warn = [ต่ำกว่า, สี] เรียงจากอันตรายสุด */
export const RINGS = Object.freeze({
  tone: '#fff3cc',   // สีเดียวกับเข็มทิศ · เปลี่ยนสีเฉพาะตอนเริ่มขาด (warn)
  list: Object.freeze([['energy', 'แรง', 'วิ่ง ขึ้นเขา และทำงานใช้แรง นั่งพักแล้วฟื้น'], ['food', 'อิ่ม', 'ค่อย ๆ หิวตามเวลา กินอาหารแล้วเต็มขึ้น'], ['warm', 'อุ่น', 'ลดตอนอากาศเย็น ผิงไฟหรือใส่เสื้อหนา'], ['wake', 'ตื่น', 'ยิ่งดึกยิ่งง่วง นอนแล้วกลับมาเต็ม']].map(Object.freeze)),
  peek: 2600,   // แตะบนจอสัมผัส : คำอธิบายค้างกี่มิลลิวินาที
  warn: Object.freeze([[20, '#ff6047'], [35, '#ff993d'], [50, '#ffda46']].map(Object.freeze)),
  gap: 62, r: 20, up: '#c4ff92', arrow: Object.freeze({ '-2': '▼▼', '-1': '▼', 0: '', 1: '▲', 2: '▲▲' }),
});
/** ลูกศรแนวโน้ม (หน่วยหลอดต่อชั่วโมงเกม) : steady ต่ำกว่านี้ = นิ่ง · fast = สองขีด · smooth ช่วงเกลี่ย · keep ออกจากระดับเมื่อต่ำกว่าเกณฑ์ × ค่านี้ · gap เวลาข้ามเกินนี้ = เริ่มนับใหม่ */
const SLOW = Object.freeze({ steady: 1.5, fast: 15, smooth: 0.1, keep: 0.7, gap: 0.5 });
export const TREND = Object.freeze({ food: SLOW, warm: SLOW, wake: SLOW, energy: Object.freeze({ steady: 20, fast: 200, smooth: 0.02, keep: 0.6, gap: 0.5 }) });
/** หลอดเต็มแล้วไม่ต้องมีลูกศรขึ้น */
export const FULL = 99.5;

/** วงเลือกกลางจอ : hold = กด Space ค้างกี่มิลลิวินาทีจึงกาง · slow = เวลาในเกมเดินเหลือเท่านี้ตอนกาง · inner = รัศมีกลางวง (ไม่เลือก) · ring outer = ขอบในขอบนอกของช่อง · gap = ช่องห่างกันกี่องศา · least = แบ่งอย่างน้อยกี่ช่อง · many = เกินนี้ย่อรูปลง · speed = เมาส์ขยับหนึ่งเท่ากับกี่เท่าในวง · max = วงย่อยมีได้กี่ช่อง · long wide = ชื่อยาวกว่านี้ใช้ตัวเล็ก */
export const WHEEL = Object.freeze({ hold: 160, slow: 0.35, inner: 60, ring: 68, outer: 190, gap: 2.5, least: 6, many: 9, speed: 1.5, swipe: 2.4, dwell: 230, tap: 260, max: 10, long: 9, wide: 14 });
/** มือถือ : ดันจอยเกินนี้ = วิ่ง (ลากเล็งใช้ AIM.drag ของ configAim.js) · คอม : กดซ้ายค้างเกินนี้ = เล็ง */
export const TOUCH = Object.freeze({ run: 0.98 });
export const MOUSE = Object.freeze({ aimAfter: 120, right: 2, left: 0 });
/** คีย์ทำกับของตรงหน้าและทำอีกอย่าง (ตัวที่เขียนบนจอ) */
export const KEY_TEXT = Object.freeze({ act: 'F', alt: 'R' });
export const ZOOM = Object.freeze({ step: 1.08 });
/** จุดขาวของเมาส์ : slack = เผื่อพลาดกี่พิกเซล · near = ไกลจากขอบของเกินนี้ไม่ต้องคิด · camp mount = รัศมีกองไฟประจำลานและม้าที่ขี่อยู่ */
export const DOT = Object.freeze({ slack: 8, near: 2.2, camp: 0.35, mount: 0.35 });
/** แสงที่ของใต้จุด (คอมเท่านั้น : บอกว่ากด F แล้วทำกับชิ้นไหน) */
export const GLOW = Object.freeze({ color: '#ffdf9a', light: 1.5, reach: 1.7, up: 0.75 });
/** คำข้างของ : up = ลอยเหนือพื้น */
export const WORDS = Object.freeze({ up: 0.45 });
/** นิ้วแตะของ (tapRules.js) : slack = เผื่อนิ้วพลาดกี่พิกเซล · tall = ความสูงตัวของแต่ละชนิด (หน่วยเกม) low = ของเตี้ยอื่น ๆ · beast cart pile = รัศมี · bank = หยุดก่อนถึงน้ำ (เท่า CLOSE ของ tapMove.js) */
export const FINGER = Object.freeze({ slack: 20, low: 0.2, tall: Object.freeze({ talk: 0.8, man: 0.8, horse: 0.8, ox: 0.7, cart: 0.45, door: 0.8, exit: 0.3, resinScrape: 0.8, poleCut: 0.8, bushCut: 0.45, machine: 0.6, camp: 0.35 }), beast: 0.28, cart: 0.4, pile: 0.18, bank: 0.5 });
/** ออกจากแผนที่ : ถามก่อนเสมอ กันกดพลาด */
export const ASK_LEAVE = Object.freeze(['door', 'exit']);
/** เป้าหมายขึ้นเมื่อเปลี่ยนแล้วจางไป (มิลลิวินาที) */
export const NOTE_MS = 9000;
/** ลูกศรเหลืองนำทางมีถึงเช้าแรก แล้วเข็มทิศรับช่วงต่อ */
export const ARROW_DAYS = 1;

export const ME_CARD = 'me', SETTINGS_CARD = 'settings';
export const PLAY_TEXT = Object.freeze({
  wheel: 'วงเลือก', swipe: 'กดปุ่มค้างไว้ รูดนิ้วไปทางช่องที่ต้องการ แล้วปล่อย', stay: 'ค้างไว้เพื่อเปิด', wheelTitle: 'เลือกทาง', letGo: 'ปล่อย = ปิด', tools: 'ของถือ', fire: 'ไฟ', food: 'ของกิน', pose: 'ท่าทาง', craft: 'ทำของ', needFire: 'ไม่มีคบเพลิง', noMatch: 'ไม่มีไม้ขีด', hand: 'มือเปล่า',
  torch: 'คบเพลิง', torchOff: 'ดับคบ', match: 'ไม้ขีด', campfire: 'ก่อไฟ', noFood: 'ไม่มีของกิน', bandage: 'พันแผล', dismount: 'ลงม้า',
  matchLeft: (n) => (n ? `ไม้ขีดเหลือ ${n} ก้าน ยืนข้างกองไฟแล้วจุดได้เลย` : 'ไม่มีไม้ขีดแล้ว ร้านเจฟมีขาย'),
  low: 'ย่อซุ่ม', walk: 'เดิน', run: 'วิ่ง', poseNow: (name) => `ท่า : ${name}`, prone: 'หมอบ', up: 'ยืนขึ้น', sit: 'นั่งพัก', stand: 'ลุก', bed: 'ปูที่นอน', sleep: 'นอน', sleepWait: 'ยังไม่ง่วง ค่ำแล้วค่อยนอน',
  open: 'เปิดเป้', map: 'แผนที่', noMap: 'ยังไม่มีแผนที่ ร้านเจฟมีขาย', act: 'ใช้ของในมือ', take: 'ทำกับของข้างตัว', drag: 'ลากออกจากปุ่มเพื่อเล็ง แล้วปล่อย',
  slotEmpty: 'ช่องนี้ยังว่าง เปิดเป้แล้วลากของมาใส่', slotGone: (name) => `${name}หมดแล้ว`, fieldOnly: (name) => `${name}ใช้ได้ในทุ่งล่าสัตว์`, noWound: 'ตอนนี้ไม่มีแผล',
  flip: 'วางไม้แล้ว กดค้างรอเสียงฉ่า แล้วปล่อยเพื่อพลิก',
  turn: 'หมุน', unplace: 'เลิกวาง', place: 'คลิก', busy: 'รอให้มือว่างก่อน', idea: (name) => `นึกออกแล้ว ทำ${name}ได้`,
  coachMouse: 'เข้าใกล้ของแล้ววางจุดขาวบนของ มีคำขึ้นแล้วคลิกหรือกด F ได้เลย · ไม่มีคำขึ้น คลิกซ้ายใช้ของในมือ · กด Space ค้างเปิดวงเลือก · Tab เปิดเป้ · K ทำของ', coachTouch: 'เข้าใกล้ของแล้วกดปุ่มมือ หรือแตะของแล้วเดินไปทำเอง · ปุ่มใหญ่ใช้ของในมือ · ปุ่มวงกลมกับปุ่มรูปคน กดค้างแล้วรูดนิ้วเลือก ปล่อย = ใช้',
  me: 'ตัวเรา', settings: 'พักสักครู่', resume: 'เล่นต่อ', north: 'น',
  keys: Object.freeze([['WASD', 'เดิน'], ['Shift', 'วิ่ง'], ['คลิกซ้าย หรือ F', 'ทำกับของที่จุดขาวชี้อยู่'], ['R', 'ทำอีกอย่าง / หมุนของที่วาง'], ['คลิกซ้ายที่อื่น', 'ใช้ของในมือ'], ['1–6', 'ของในช่องซ้าย'], ['Space ค้าง', 'วงเลือกกลางจอ'], ['หมุนล้อเมาส์', 'ซูม (หรือ + −)'], ['คลิกขวาแล้วลาก', 'หมุนกล้อง'], ['C', 'ย่อ (ตอนสู้ = กัน)'], ['V', 'นั่ง (ตอนสู้ = ถอยหลบ)'], ['Z', 'หมอบ'], ['T', 'คบเพลิง'], ['Tab', 'เป้และของบนพื้น'], ['K', 'ทำของ'], ['B', 'พันแผล'], ['M', 'กางแผนที่']].map(Object.freeze)),
});
