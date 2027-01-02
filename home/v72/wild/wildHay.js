// wildHay.js — ตรงไหนมีหญ้าแห้ง : สูตรเดียวกับเชดเดอร์พื้นใน tundraFloor.js (กอหญ้าจึงขึ้นตรงหย่อมสีฟางพอดี) · ตรรกะล้วน
import { biomeAt } from './biome.js';
import { TUNDRA } from './configTundra.js';
import { noise as coverNoise } from '../mood/moodRules.js';

const { wave: [W0, W1], from: [LOW, FULL], stray } = TUNDRA.hay;
export function hayAt(x, z) {
  const t = Math.max(0, Math.min(1, (coverNoise(x * W0 + 3.7, z * W0 + 3.7) * 0.62 + coverNoise(x * W1 + 11.3, z * W1 + 11.3) * 0.38 - LOW) / (FULL - LOW)));
  return t * t * (3 - 2 * t);
}
const luck = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
/** จุดนี้ไม่มีกอหญ้าไหม · เขตเขียวขึ้นเต็มทุกที่ */
export const noHay = (x, z) => luck(x, z) > Math.max(stray + (1 - stray) * hayAt(x, z), biomeAt(x, z)[0]);
