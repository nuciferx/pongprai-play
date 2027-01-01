// configRoad.js — ทางเดินระหว่างแผนที่ก่อนมีบ้าน : นาทีในเกมต่อคู่ (เดินเท้า) และข้อความการ์ดเลือกทาง
import { tuned } from '../tune.js';

/** คีย์ = สองแผนที่เรียงตามตัวอักษร ขาไปกับขากลับเท่ากัน · ไม่มีคู่ = เดินถึงกันตรง ๆ ไม่ได้ */
export const CH1_ROAD = tuned('CH1_ROAD', { min: { 'gate-market': 3, 'gate-hunting': 40, 'hunting-market': 43 } });
export const ROAD_TEXT = Object.freeze({ exit: 'ออกเดินทาง', title: 'จะไปไหน', walk: 'ใช้เวลาราว' });
export const ROAD_PANEL = 'roads';
