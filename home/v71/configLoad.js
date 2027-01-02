// configLoad.js — หน้าโหลด : น้ำหนักขั้นตอน ขนาดไฟล์ เวลา ข้อความ และคำแนะนำ · ใช้โดย loadScreen.js boot.js
// ข้อความตอนโหลดพลาด/ช้า อยู่ที่ data-* ของ #load ใน index.html (loadGuard.js ต้องใช้ได้แม้โมดูลโหลดไม่ขึ้น)
import { BED, SLEEP } from './ch1/configSleep.js';
import { BODY } from './ch1/configBody.js';
import { FIRE } from './ch1/configFire.js';
import { CH1_LODGE } from './ch1/configLodge.js';
import { SHOP_TEXT } from './ch1/configShop.js';

/** ไบต์ของ art.json (หลังคลายการบีบอัด) : แก้ไฟล์แล้วคลาดเล็กน้อยได้ แถบไม่เกินส่วนของมัน */
export const ART_BYTES = 14979829;
/** สัดส่วนบนแถบ เรียงตามลำดับที่เกิด (รวม = 1) */
export const LOAD_STEPS = Object.freeze({ save: 0.03, art: 0.4, hero: 0.05, code: 0.17, scene: 0.15, first: 0.08, assets: 0.12 });
export const STEP_TEXT = Object.freeze({
  save: 'กำลังอ่านเซฟ', art: 'กำลังโหลดของในโลก', hero: 'กำลังโหลดข้อมูลตัวละคร', code: 'กำลังเปิดแผนที่', scene: 'กำลังสร้างฉาก', first: 'กำลังวาดภาพแรก', assets: 'กำลังโหลดโมเดล',
});
/** cap = รอไฟล์ที่ค้างของ DefaultLoadingManager นานสุด (มิลลิวินาที) · poll/calm = ว่างติดกันกี่รอบจึงนับว่าเสร็จ · fade = ม่านจาง */
export const LOAD_TIME = Object.freeze({ cap: 12000, poll: 100, calm: 2, fade: 400 });
/** auto=1 ข้ามปุ่ม · press=1 บังคับให้มีปุ่ม · travel = ธง sessionStorage ตอนเปลี่ยนแผนที่ */
export const LOAD_ASK = Object.freeze({ auto: 'auto', press: 'press', on: '1', travel: 'scavenger-travel' });
export const LOAD_TEXT = Object.freeze({ fresh: 'เริ่มเกม', resume: 'เล่นต่อ', ready: 'พร้อมแล้ว', home: 'ฟาร์มเก่า' });

const hours = (min) => Math.round(min / 60 * 10) / 10;
const clock = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:00`;
/** คำแนะนำของบทที่ 1 (สุ่มหนึ่งข้อต่อการโหลด) */
export const LOAD_TIPS = Object.freeze([
  'ง่วงจนหมดแรงฝืน ตัวเราจะหลับตรงนั้นเอง หาที่นอนไว้ก่อน',
  'หิวหรือหนาวไม่ทำให้สลบ แต่แรงสูงสุดจะลดลง',
  `อากาศเริ่มหนาวตอน ${clock(BODY.coldFrom)} น. กองไฟช่วยได้`,
  `ไม้หนึ่งท่อนต่ออายุกองไฟได้ ${hours(FIRE.log)} ชั่วโมง`,
  'ไม้ขีดหาได้จากกองขยะหน้าประตู หรือซื้อจากเจฟ',
  'คบเพลิงทำจากกิ่งไม้ กับผ้าเก่าหรือหญ้าแห้ง และยางไม้',
  'เนื้อดิบกินไม่ได้ ต้องย่างที่กองไฟก่อน',
  `เจฟรับซื้อ${SHOP_TEXT.tipSub.split(' · ')[0]}`,
  `เรือนของ Martha มีห้องให้พัก คืนละ ${CH1_LODGE.price} เหรียญ`,
  ...(SLEEP.cap[BED.bag] > SLEEP.cap[BED.ground] ? ['นอนในถุงนอนดีกว่านอนพื้น ตื่นมาแรงเต็มได้มากกว่า'] : []),
]);
