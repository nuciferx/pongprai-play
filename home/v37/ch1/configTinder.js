// configTinder.js — กิ่งไม้และหญ้าแห้งริมทาง เก็บด้วยมือเปล่า มีใหม่ทุกเช้า · เพิ่มจุด = ต่อท้ายรายการของแผนที่นั้น (ลำดับคือช่องที่จำในเซฟ)
import { tuned } from '../tune.js';

const spot = (item, x, z) => Object.freeze({ item, x, z });
export const TINDER_SPOTS = Object.freeze({
  gate: Object.freeze([spot('wood', -8.6, 3.1), spot('fiber', -8.2, -3.2)]),
  hunting: Object.freeze([spot('wood', -31, -1), spot('fiber', -29, 1.2), spot('wood', -22, 1.1), spot('fiber', -13, -1.1),
    spot('fiber', -36, 1.3), spot('fiber', -25, -1.3), spot('fiber', -18, 1.3), spot('fiber', -9, 1.3)]),
});
/** ได้กี่ชิ้นต่อจุด · ms = เวลาจริงของท่า · r = ระยะแตะ */
export const TINDER = tuned('TINDER', { wood: 1, fiber: 1, ms: 1100, r: 0.3 });
export const TINDER_KIND = 'tinderPick';
export const TINDER_TEXT = Object.freeze({ wood: 'เก็บกิ่งไม้', fiber: 'เก็บหญ้าแห้ง' });
/** กิ่ง = [x, z, ยาว, มุม, หนา] · หญ้า = กอตั้งบานออก : จำนวนใบ กว้าง สูง หนา (ต้องสูงพ้นหญ้าเขียวในทุ่ง) */
export const TINDER_VIEW = Object.freeze({
  part: 'tinder', stick: '#7A5636', bark: '#5E4029', straw: '#EBC968', dry: '#CFA54A',
  sticks: Object.freeze([[0, 0, 0.44, 0.3, 0.024], [0.03, 0.05, 0.36, 1.1, 0.019], [-0.04, 0.02, 0.3, -0.7, 0.017]]),
  blades: 26, wide: 0.27, tall: 0.42, thick: 0.017,
});
