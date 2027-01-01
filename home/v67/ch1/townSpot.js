// townSpot.js — ตรงไหนคือในเมือง : ใช้แทนการเทียบชื่อแผนที่ · ตรรกะล้วน
// แผนที่ตลาดทั้งแผ่นคือเมือง · แผนที่ใหญ่มีเมืองเป็นส่วนหนึ่ง ผังบอกเองด้วย S.town = { place(o) พิกัดตลาด → พิกัดของแผนที่นี้, has(p) อยู่ในกำแพงไหม }
import { CH1_WHERE } from './configSave.js';

const WHOLE = Object.freeze({ place: (o) => o, has: () => true });
/** ทั้งแผนที่คือเมืองไหม (วางของไม่ได้เลย) */
export const allTown = (S) => S.id === CH1_WHERE;
/** เมืองบนแผนที่นี้ · ไม่มี = null */
export const townOf = (S) => (allTown(S) ? WHOLE : S.town ?? null);
export const inTown = (S, p) => !!townOf(S)?.has(p);
