// configSave.js — ค่าคงที่ของเซฟและจุดเริ่มบทที่ 1 : เลขรุ่น โหมด คีย์ เครื่องมือ แผนที่ที่รู้จัก ข้อความบอกผู้เล่น
import { tuned } from '../tune.js';

export const SAVE_VERSION = 3;
/** ชุดกติกาใน g.mode */
export const MODE = Object.freeze({ classic: 'classic', chapter: 'ch1' });
/** ลิงก์ทดลอง ?ch=1 · ท้ายคีย์ที่ต่อจากคีย์เซฟหลัก */
/** live=1 คู่กับ map=valley = เล่นจริงบนแผนที่ใหญ่ (ไม่ใส่ = ทดลองเดิน) */
export const SAVE_QUERY = Object.freeze({ name: 'ch', chapter: '1', live: 'live', on: '1' });
export const SAVE_TAG = Object.freeze({ chapter: 'ch1', backup: 'backup-v', broken: 'broken', safe: 'safe', trial: Object.freeze(['valley', 'wild']), live: 'live' });
/** ผลการอ่านที่ไม่ได้เซฟ : ไม่มีเซฟ · อ่านไม่ได้ · มาจากรุ่นที่ใหม่กว่า */
export const SAVE_FAIL = Object.freeze({ empty: 'empty', broken: 'broken', newer: 'newer' });

/** เกมใหม่บทที่ 1 : ของติดตัว */
export const CH1_START = tuned('CH1_START', { bag: { scrap: 2 } });
export const CH1_WHERE = 'market';
export const CH1_PLACES = Object.freeze(['market', 'gate', 'hunting']);
/** เครื่องมือของเกมเดิม : ใช้ได้เสมอ · ใช้ได้เมื่อเปิดโรงเก็บของแล้ว */
export const CLASSIC_TOOLS = Object.freeze({ always: Object.freeze(['spear', 'axe', 'sickle', 'hammer', 'hoe']), shed: Object.freeze(['crowbar', 'saw']) });

export const SAVE_TEXT = Object.freeze({
  ok: 'รับทราบ',
  broken: Object.freeze({ title: 'อ่านเซฟเดิมไม่ได้', text: 'เก็บเซฟเดิมไว้ในเครื่องนี้แล้ว รอบนี้เริ่มเกมใหม่ให้' }),
  brokenFull: Object.freeze({ title: 'อ่านเซฟเดิมไม่ได้', text: 'เซฟเดิมยังอยู่ที่เดิม แต่ที่เก็บในเครื่องเต็ม รอบนี้เล่นใหม่ได้ แต่จะไม่ถูกเก็บไว้เมื่อปิดหน้า' }),
  newer: Object.freeze({ title: 'เซฟนี้มาจากเกมรุ่นใหม่กว่า', text: 'เซฟเดิมยังอยู่ครบ ลองโหลดหน้าเว็บใหม่อีกครั้ง ถ้าเล่นต่อตอนนี้จะเป็นเกมใหม่ที่ไม่ถูกเก็บไว้เมื่อปิดหน้า' }),
});
