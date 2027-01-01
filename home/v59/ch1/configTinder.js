// configTinder.js — กิ่งไม้และหญ้าแห้งริมทาง เก็บด้วยมือเปล่า มีใหม่ทุกเช้า · เพิ่มจุด = ต่อท้ายรายการของแผนที่นั้น (ลำดับคือช่องที่จำในเซฟ)
import { tuned } from '../tune.js';
import { VALLEY_TINDER } from './configValleySpots.js';

const spot = (item, x, z) => Object.freeze({ item, x, z });
export const TINDER_SPOTS = Object.freeze({
  valley: VALLEY_TINDER,
  gate: Object.freeze([spot('wood', -8.6, 3.1), spot('fiber', -8.2, -3.2)]),
  hunting: Object.freeze([spot('wood', -31, -1), spot('fiber', -29, 1.2), spot('wood', -22, 1.1), spot('fiber', -13, -1.1),
    spot('fiber', -36, 1.3), spot('fiber', -25, -1.3), spot('fiber', -18, 1.3), spot('fiber', -9, 1.3)]),
});
/** ได้กี่ชิ้นต่อจุด · ms = เวลาจริงของท่า · r = ระยะแตะ */
export const TINDER = tuned('TINDER', { wood: 1, fiber: 1, ms: 1100, r: 0.3 });
export const TINDER_KIND = 'tinderPick';
export const TINDER_TEXT = Object.freeze({ wood: 'เก็บกิ่งไม้', fiber: 'เก็บหญ้าแห้ง' });
