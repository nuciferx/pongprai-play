// minePlan.js — วางชิ้นเหมืองบนลานของเขาแต่ละลูก : ปากอุโมงค์ชิดผาตัด หอกว้าน ยุ้งแร่ ราง รถแร่ กองแร่ · คืนรายการรูปเดียวกับ PLACES ใน configPlaces.js · ตรรกะล้วน · เมตร
import { MINE_LAYOUT } from './configMine.js';

/** จุดในกรอบลาน (หน้า +Z = ออกจากเขา) → แผนที่ */
function put(m, [node, x, z, turn, extra = {}], i) {
  const yaw = Math.atan2(-m.up[0], -m.up[1]), c = Math.cos(yaw), s = Math.sin(yaw);
  return { id: `${m.id}-${i}`, node, x: m.x + x * c + z * s, z: m.z + z * c - x * s, yaw: yaw + turn, y: m.y, ...extra };
}
/** mines = [{ id, x, z, y, up }] */
export const minePieces = (mines) => mines.flatMap((m) => MINE_LAYOUT.map((row, i) => put(m, row, i)));
