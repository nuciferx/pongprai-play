// stormRules.js — พายุหิมะตอนนี้อยู่ช่วงไหน : คิดจากนาฬิกาเกมล้วน ๆ เซฟเดิมเวลาเดิมได้พายุเดิม · ตรรกะล้วน
// g.storm (ไม่มีก็ได้) = { from } พายุที่สั่งเริ่มเอง หน่วยเดียวกับ clockOf · g.dry = อยู่ฝั่งทะเลทราย พายุเป็นฝุ่น ไม่หนาว
import { DUST, DUST_MAPS, STORM, STORM_MAPS } from './configStorm.js';

const DAY_MIN = 1440, clamp01 = (x) => Math.min(1, Math.max(0, x)), smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const clock = (g) => g.day * DAY_MIN + g.min;
/** วันนี้มีพายุไหม → นาทีสัมบูรณ์ที่เริ่มก่อตัว | null */
export function stormOfDay(day, { first, every } = STORM) {
  const n = (day - first) / every; if (n < 0 || !Number.isInteger(n)) return null;
  const [lo, hi] = STORM.at;
  return day * DAY_MIN + Math.round(lo + (hi - lo) * ((0.4 + n * 0.618) % 1));
}
/** พายุลูกล่าสุดที่เริ่มแล้ว | null */
function latest(g) {
  const now = clock(g), from = [g.storm?.from];
  for (let day = g.day; day >= Math.max(0, g.day - 1); day--) from.push(stormOfDay(day, g.dry ? DUST : STORM));
  const started = from.filter((t) => Number.isFinite(t) && t <= now);
  return started.length ? Math.max(...started) : null;
}
/** ช่วงที่หนาว นับจากเริ่มก่อตัว [เริ่ม, จบ] */
const coldSpan = () => [STORM.warn + STORM.rise, STORM.warn + STORM.rise + STORM.hold];
const CALM = Object.freeze({ warn: 0, full: 0, fresh: 0, leaving: false });
/** ณ ตอนนี้บนแผนที่ where → warn = ฟ้ามืดลมแรงขึ้น · full = พายุเต็มตัว · fresh = หิมะใหม่ที่คลุมพื้น (ทั้งหมด 0–1) · leaving = กำลังซา */
export function stormAt(g, where = g.where) {
  const from = (g.dry ? DUST_MAPS : STORM_MAPS).includes(where) ? latest(g) : null; if (from === null) return CALM;
  const d = clock(g) - from, [start, end] = coldSpan(), out = smooth((d - end) / STORM.fade);
  return { warn: smooth(d / STORM.warn) * (1 - out), full: smooth((d - STORM.warn) / STORM.rise) * (1 - out), fresh: smooth((d - STORM.warn) / (STORM.rise + STORM.hold * 0.6)) * (1 - clamp01((d - end) / STORM.settle)), leaving: d > end };
}
/** อยู่กลางพายุหิมะ (หนาวเท่ากับหรือกว่ากลางคืน) */
export function inStorm(g) {
  const from = STORM_MAPS.includes(g.where) && !g.dry ? latest(g) : null; if (from === null) return false;
  const d = clock(g) - from, [start, end] = coldSpan();
  return d >= start && d < end;
}
/** อีกกี่นาทีความหนาวจากพายุจะเปลี่ยน (รายการ มีทั้งลูกนี้และลูกที่จะเริ่มวันนี้) */
export function stormEdges(g) {
  if (!STORM_MAPS.includes(g.where) || g.dry) return [];
  const now = clock(g), from = [latest(g), stormOfDay(g.day)].filter((t) => t !== null);
  return from.flatMap((t) => coldSpan().map((d) => t + d - now));
}
