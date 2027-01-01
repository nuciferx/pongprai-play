// configStone.js — ก้อนหินเก็บได้ : จุดในแต่ละแผนที่ และจำนวน · เพิ่มจุด = ต่อท้ายรายการของแผนที่นั้น (ลำดับคือช่องที่จำในเซฟ)
import { tuned } from '../tune.js';
import { VALLEY_STONES } from './configValleySpots.js';

export const STONE_SPOTS = Object.freeze({
  valley: VALLEY_STONES,
  gate: Object.freeze([{ x: -12.4, z: 2.7 }, { x: -5.5, z: -3.3 }, { x: 5.5, z: 2.9 }]),
  hunting: Object.freeze([{ x: -35, z: 1 }, { x: -26, z: -1 }, { x: -17, z: 1 }, { x: -9, z: -1 }]),   // ริมทางเดินเข้าทุ่ง
});
/** n = ได้กี่ก้อนต่อจุด · ms = เวลาจริงของท่า · r = ระยะแตะ */
export const STONE = tuned('STONE', { n: 1, ms: 1100, r: 0.3 });
export const STONE_ITEM = 'stone', STONE_KIND = 'stonePick';
export const STONE_TEXT = Object.freeze({ pick: 'เก็บหิน' });
export const STONE_VIEW = Object.freeze({ part: 'stones', color: '#85827A', lumps: Object.freeze([[-0.1, 0.02, 0.13, 0.12], [0.11, -0.03, 0.11, 0.1], [0.02, 0.13, 0.09, 0.08]]) });   // lumps = [x, z, รัศมี, สูง]
