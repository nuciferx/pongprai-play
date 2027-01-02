// valleyMeadow.js — ทุ่งหญ้าของแผนที่ใหญ่ : ตรงไหนเป็นหย่อมพงสูง · ใช้ร่วมกันทั้งกอหญ้าใกล้ กลาง ไกล และสีพื้นสุดสายตา ทุกระยะจึงตรงกัน (ไม่รู้จัก three)
import { ramp, soft } from 'quad/relief.js';
import { VALLEY_MEADOW as M } from './configMeadow.js';
import { GRID, SHIFT } from './valleyLand.js';

/** ความเป็นพงสูง 0–1 : หย่อมกว้าง ขอบหยัก */
export function tallness(x, z) {
  const [big, small] = M.wave, n = soft(x * big, z * big, M.seed + SHIFT) * (1 - M.ragged) + soft(x * small, z * small, M.seed + SHIFT + 5) * M.ragged;
  return ramp(M.patch[0], M.patch[1], n);
}
export const inThicket = (x, z) => tallness(x, z) > 0.5;

/** แผนที่หย่อมพงทั้งผืน → { data 0–255 ต่อจุด, w, h, x0, z0, wide, deep } สำหรับย้อมพื้นไกล */
export function thicketMap() {
  const wide = (GRID.nx - 1) * GRID.step, deep = (GRID.nz - 1) * GRID.step, w = Math.round(wide / M.texel), h = Math.round(deep / M.texel), data = new Uint8Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) data[k++] = 255 * tallness(GRID.x0 + (i + 0.5) / w * wide, GRID.z0 + (j + 0.5) / h * deep);
  return { data, w, h, x0: GRID.x0, z0: GRID.z0, wide, deep };
}
