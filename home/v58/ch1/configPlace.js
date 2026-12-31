// configPlace.js — ของที่วางเองได้ในบทที่ 1 : ชนิด ระยะเว้น และข้อความ · กติกาอยู่ใน placeRules.js
// เพิ่มชนิดใหม่ = หนึ่งแถวใน PLACE_KINDS + หนึ่งสูตรใน RECIPES (configCraft.js) ที่ out: { place: คีย์เดียวกัน } · การใช้งานหลังวาง (ปุ่มที่ของ) อยู่ในไฟล์ชิ้นส่วนของชนิดนั้น
import { tuned } from '../tune.js';
import { CAMPFIRE } from './configBody.js';
import { GRASS_BED } from './configSleep.js';

/** reach = วางไกลจากตัวเราได้เท่านี้ (1.8 หน่วย ≈ 3.9 ม.) · front = เงาอยู่หน้าตัวเราเท่านี้เมื่อไม่ได้ชี้ · turn = หมุนครั้งละ (องศา)
 *  things travel = เว้นจากขอบของที่ใช้ได้ และจากจุดเดินทาง · slope = พื้นเอียงได้สูงสุด (สูงต่อราบ) */
export const PLACE = tuned('PLACE', { reach: 1.8, front: 1.1, turn: 45, things: 0.75, travel: 1.5, slope: 0.28 });

/** ชนิดของที่วาง (คีย์ = kind ใน g.placed) :
 *  name  = ชื่อในข้อความ · r = รัศมี · solid = เดินทะลุไม่ได้ · max = วางได้กี่ชิ้นต่อแผนที่
 *  model = { file (ใน ch1/models), node, scale } · back = ของที่คืนเมื่อรื้อ · spare = ยังไม่ได้ใช้ (untouched(p)) คืนครบตามสูตร
 *  takeMs = เวลาจริงของท่ารื้อ */
export const PLACE_KINDS = Object.freeze({
  [CAMPFIRE]: Object.freeze({
    name: 'กองไฟ', r: 0.24, solid: true, max: 1, takeMs: 1500,
    model: Object.freeze({ file: './models/campfire.glb', node: 'prop_campfire', scale: 0.46 }),
    back: Object.freeze({ stone: 2 }), untouched: (p) => p.until === undefined,
  }),
  [GRASS_BED]: Object.freeze({
    name: 'ที่นอนหญ้า', r: 0.46, solid: false, max: 1, takeMs: 1200,
    model: Object.freeze({ file: './models/grass_bed.glb', node: 'grass_bed', scale: 1 }),
    back: Object.freeze({ fiber: 2 }),
  }),
});

/** kind ของงานและเหตุการณ์ */
export const PLACE_ACT = Object.freeze({ here: 'placeHere', take: 'placeTake' });
export const PLACE_EVENT = Object.freeze({ placed: 'placed', taken: 'placeTaken' });
export const PLACE_TEXT = Object.freeze({
  here: 'วางตรงนี้', take: (name) => `รื้อ${name}`, back: 'ได้คืน', none: 'ไม่ได้ของคืน',
  mouse: 'คลิกเพื่อวาง · R หมุน · Esc ยกเลิก', touch: 'แตะพื้นเพื่อย้ายเงา', stop: 'ยังไม่ได้วาง ของยังอยู่ครบ', busy: 'ทำอย่างอื่นอยู่ วางของไม่ได้ตอนนี้',
  town: (name) => `ในเมืองวาง${name}ไม่ได้ ออกไปนอกประตูก่อน`, max: (name) => `มี${name}ในที่นี้แล้ว รื้อของเก่าก่อนถึงจะวางใหม่ได้`,
  far: 'ไกลเกินมือถึง', close: 'ใกล้ตัวเกินไป', edge: 'พ้นเขตที่เดินได้', road: 'ขวางทางเดิน ขยับออกไปข้างทาง', water: 'ใกล้น้ำเกินไป',
  travel: 'ใกล้ทางเข้าออกเกินไป', things: 'ใกล้ของที่ต้องหยิบหรือใช้เกินไป', block: 'มีของขวางอยู่', slope: 'พื้นเอียงเกินไป', trap: 'วางตรงนี้แล้วจะเดินออกไม่ได้',
});
/** ภาพเงา : สีเมื่อวางได้/ไม่ได้ · lift = ยกจากพื้นกันภาพซ้อน · every = ตรวจซ้ำทุกกี่วินาทีเมื่อเงาไม่ขยับ */
export const PLACE_VIEW = Object.freeze({ good: '#7BE05A', bad: '#FF4A38', alpha: 0.9, glow: 0.35, disc: 0.3, lift: 0.03, every: 0.2, tapPx: 8, clear: 0.62, warn: 'โหลดภาพของที่วางไม่ได้' });
