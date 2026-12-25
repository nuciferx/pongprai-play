// beastsTrip.js — เดินทางข้ามแผนที่ใช้เวลา : นาทีตามปลายทาง × ตัวคูณวิธีเดินทาง · สัตว์ที่ขี่/จูงไปด้วย · ข้ามคืนถ้าเลยเวลานอน · ตรรกะล้วน
import { BEAST } from './configAnimals.js';
import { TOWN } from './configTown.js';
import { hasHome, isChapter } from './ch1/mode.js';
import { roadMinutes } from './ch1/roadRules.js';
import { passMinutes } from './ch1/timeRules.js';

const MODE = Object.freeze({ foot: 'เดินเท้า', horse: 'ขี่ม้า', ox: 'จูงวัวลากเกวียน' });
const modeOf = (g) => (g.ride === 'horse' ? 'horse' : g.ride === 'ox' ? 'ox' : 'foot');
export const timeText = (m) => (m >= 60 ? `${Math.floor(m / 60)} ชั่วโมง${m % 60 ? ` ${m % 60} นาที` : ''}` : `${m} นาที`);

/** ย้ายสัตว์ที่ตามตัวเราไปแผนที่ to (วางข้างจุดเกิดตอนเปิดแผนที่) */
function bring(g, to) {
  const { ox, horse } = g.beasts;
  if (g.ride === 'horse') Object.assign(horse, { where: to, fresh: true });
  if (g.ride === 'ox') Object.assign(ox, { where: to, fresh: true });
}
/** from → to ใช้เวลาเท่าไร · ฟาร์ม 'home' อยู่ปลายหนึ่ง = ตาม travelMin × วิธีเดินทาง · ประตูระหว่างแผนที่ย่อย (site ↔ site) = TOWN.doorMin คงที่ · ยังไม่มีบ้าน = ตามคู่ต้นทาง–ปลายทาง (ch1/configRoad.js) × วิธีเดินทาง · ไม่แก้ g */
export function tripMinutes(g, from, to) {
  const road = hasHome(g) ? null : roadMinutes(from, to);
  if (road != null) return Math.round(road * BEAST.timeK[modeOf(g)]);
  if (from !== 'home' && to !== 'home') return TOWN.doorMin;
  const site = from === 'home' ? to : from;
  return Math.round((BEAST.travelMin[site] ?? 0) * BEAST.timeK[modeOf(g)]);
}
/**
 * เดินทางจริง : เวลาในเกมเดินหน้า ความอิ่มลดตามนาที สัตว์ไปด้วย · เลยเวลานอน (lateOf) → ผ่านคืน ถึงตอนเช้าวันถัดไป
 * คืนข้อความบอกผู้เล่น ('' ถ้าไม่ใช้เวลา)
 */
export function journey(g, from, to) {
  const min = tripMinutes(g, from, to), how = MODE[modeOf(g)];
  bring(g, to);
  if (!min) return '';
  const day = g.day; passMinutes(g, min);
  const night = isChapter(g) ? ` · เลยเที่ยงคืนแล้ว วันที่ ${g.day}` : ` · ข้ามคืนระหว่างทาง ถึงตอนเช้าวันที่ ${g.day}`;
  return `${how} ใช้เวลา ${timeText(min)}${g.day > day ? night : ''}`;
}
