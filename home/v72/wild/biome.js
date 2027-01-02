// biome.js — ตรงไหนเป็นทุนดรา เขียว หรือหิมะ : คิดครั้งเดียวต่อเลขแผนที่ เก็บเป็นตาราง ภาพและกติกาอ่านค่าเดียวกัน · ตรรกะล้วน ไม่รู้จัก three
import { noise } from '../mood/moodRules.js';
import { GRID, SHIFT, WILD, nodeY } from '../valleyLand.js';
import { BIOME as B, BIOME_LOOK as L, BIOME_TREES } from './configBiome.js';

const { nx, nz, step, x0, z0 } = GRID, smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const field = (x, z, salt) => noise(x * B.wave[0] + salt, z * B.wave[0] + salt * 1.7) * (1 - B.ragged) + noise(x * B.wave[1] + salt, z * B.wave[1] - salt) * B.ragged;
/** ค่าที่มีพื้นที่เหนือมัน share ส่วน */
function level(values, share) { const s = Float32Array.from(values.filter((_, i) => i % 7 === 0)).sort(); return s[Math.floor(s.length * (1 - share))]; }

/** ตาราง nx × nz ช่องละ [เขียว, หิมะ] 0–255 */
function paint() {
  const total = nx * nz, cold = new Float32Array(total), lush = new Float32Array(total), out = new Uint8Array(total * 2), salt = 40 + (SHIFT % 4001) * 0.731; let top = 1e-6;
  for (let j = 0; j < nz; j += 4) for (let i = 0; i < nx; i += 4) top = Math.max(top, nodeY(i, j));
  for (let j = 0, n = 0; j < nz; j++) for (let i = 0; i < nx; i++, n++) {
    const x = x0 + i * step, z = z0 + j * step, y = Math.max(0, nodeY(i, j) / top);
    cold[n] = field(x, z, salt) + B.high * y; lush[n] = field(x, z, salt + 137) - B.low * y;
  }
  const c = level(cold, B.share.snow); for (let n = 0; n < total; n++) if (cold[n] > c - B.thaw) lush[n] = -9;   // หิมะได้ที่ก่อน มีแถบทุนดราคั่น แล้วเขียวแบ่งจากที่เหลือ
  const g = level(lush, B.share.green);
  for (let n = 0; n < total; n++) { const s = smooth(c - B.edge, c + B.edge, cold[n]); out[n * 2] = 255 * smooth(g - B.edge, g + B.edge, lush[n]) * (1 - s); out[n * 2 + 1] = 255 * s; }
  return out;
}
/** null = ไม่ใช่แผนที่สุ่ม */
export const BIOMES = WILD ? { data: paint(), nx, nz, step, x0, z0 } : null;

/** ที่จุด (x, z) → [เขียว, หิมะ] 0–1 */
export function biomeAt(x, z) {
  if (!BIOMES) return [0, 0];
  const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / step)), w = Math.max(0, Math.min(nz - 1.001, (z - z0) / step)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, D = BIOMES.data;
  const at = (k) => { const p = (m, n) => D[((j + n) * nx + i + m) * 2 + k]; return ((p(0, 0) * (1 - a) + p(1, 0) * a) * (1 - b) + (p(0, 1) * (1 - a) + p(1, 1) * a) * b) / 255; };
  return [at(0), at(1)];
}
/** พื้นใต้เท้าสำหรับเสียงก้าว : ชื่อใน GROUND ของ sounds/configSounds.js · null = ตามอากาศของแผนที่ */
export function soilAt(x, z) { const [green, snow] = biomeAt(x, z); return snow > L.sound ? 'snow' : green > L.sound ? 'grass' : 'dirt'; }
/** กอหญ้าสูงกี่เท่าของเดิม */
export function tallAt(x, z) { const [green, snow] = biomeAt(x, z), [g, s] = L.grass.tall; return 1 + (g - 1) * green + (s - 1) * snow; }
/** ต้นไม้ในเขตเขียวและหิมะเปลี่ยนชนิดให้เข้ากับพื้น ตำแหน่งเดิมทุกต้น · kinds = VALLEY_TREES.kinds */
export function settle(trees, kinds) {
  for (const t of trees) {
    const [green, snow] = biomeAt(t.x, t.z), to = (snow > 0.5 ? BIOME_TREES.snow : green > 0.5 ? BIOME_TREES.green : {})[t.id]; if (!to) continue;
    const id = to[Math.floor(t.yaw * 97) % to.length];
    t.h *= kinds[id].h / kinds[t.id].h; t.r = kinds[id].r; t.id = id;
  }
  return trees;
}
