// อายุใช้งานนับครั้งที่ตัดสำเร็จ หรือนาทีที่สวมตอนตื่น (วันละประมาณ 960 นาที)
import { tuned } from '../tune.js';

export const MEND = tuned('MEND', {
  knifeUses: 14, macheteUses: 28, slow: 1.5, warmth: 0.5, notice: 0.8,
  minutes: { jacket: 2880, shirt: 3600, trousers: 3360, boots: 3840, hoodie: 3120, jeans: 3600, army: 3840, denim: 4080, cap: 3360, brim: 3840, beanie: 3120, pack: 3360 },
  min: 12, ms: 1800, stone: 1, cloth: 1, rope: 1,
});
export const STRAP = 'pack';
export const MEND_GROUP = 'mend';
export const MEND_TEXT = Object.freeze({
  group: 'ซ่อม', done: (action) => action + 'แล้ว', worn: 'เริ่มสึก', blocked: 'สายเป้สึก ซ่อมด้วยเชือกก่อนมัดเพิ่ม',
  edge: { action: 'ลับ', bad: 'ทื่อ', why: 'ลับกับหินให้ตัดได้เร็วเหมือนเดิม หินยังอยู่' },
  clothes: { action: 'ปะ', bad: 'ขาด', why: 'ใช้ผ้าเก่าปะให้กันหนาวได้เท่าเดิม' },
  strap: { name: 'สายเป้', action: 'ซ่อม', bad: 'สึก', why: 'ใช้เชือกซ่อมสายให้มัดของข้างเป้ได้อีก' },
});
