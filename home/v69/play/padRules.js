// padRules.js — ปุ่มใหญ่ของมือถือทำอะไร : ขึ้นกับของในมืออย่างเดียว ของและคนรอบตัวไม่เปลี่ยนความหมายของปุ่ม · ตรรกะล้วน
import { BOW, GUN_IDS } from '../guns/configGuns.js';
import { WEAPONS } from '../configWeapons.js';
import { THROW_ID } from '../ch1/configThrow.js';

/** job = กำลังตกปลา ย่าง หรือวางของ : ปุ่มเป็นของงานนั้นทั้งหมด (กดค้าง ปล่อย) */
export const PAD = Object.freeze({ job: 'job', swing: 'swing', reload: 'reload', tell: 'tell' });
const plan = (tap, drag) => Object.freeze({ tap, drag });
const JOB = plan(PAD.job, false), HIT = plan(PAD.swing, false), NONE = plan(null, false);

/** held = ของในมือ (null = มือเปล่า) · job = มีงานที่ครองปุ่มอยู่ · fighting = คนกำลังเอาเรื่อง → { tap: สิ่งที่แตะแล้วเกิด | null, drag: ลากเพื่อเล็งได้ } */
export function padOf({ held, job, fighting }) {
  if (job) return JOB;
  if (!held) return fighting ? HIT : NONE;
  if (GUN_IDS.includes(held)) return plan(held === BOW ? PAD.tell : PAD.reload, true);
  if (held === THROW_ID) return plan(PAD.tell, true);
  return WEAPONS[held]?.thrown ? plan(PAD.swing, true) : HIT;
}
