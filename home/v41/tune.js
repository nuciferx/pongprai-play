// tune.js — ค่าปรับของผู้เล่น : อ่านค่าทับจาก localStorage ตอนโหลดโมดูล แล้วผสมเข้าตารางใน config ก่อนแช่แข็ง
// รูปที่เก็บ : { "RULE.walk": 2, "VITAL.faint.hours": 6 } · คีย์ต้องอยู่ใน tuneSchema.js และค่าต้องผ่านชนิด/ช่วง ไม่งั้นทิ้ง
// ไม่มี localStorage (node, โหมดส่วนตัว) → ใช้ค่าเดิมทั้งหมด · ไฟล์นี้ไม่ import config (กันวงรอบ)
import { TUNE_LIMITS } from './tuneSchema.js';

export const TUNE_KEY = 'pongprai-tune-v1';
const registry = new Map();   // section → ค่าเริ่ม (ไว้ให้หน้าตั้งค่าอ่านว่าค่าเดิมคืออะไร)

const isPlain = (v) => v !== null && typeof v === 'object';
const copy = (v) => (Array.isArray(v) ? v.map(copy) : isPlain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
const freeze = (v) => { if (isPlain(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };

/** ค่าที่ผ่านช่วงและชนิดของคีย์นั้น (จำนวนเต็มถ้าขั้น step เป็นจำนวนเต็ม) */
export function valid(key, value) {
  const lim = TUNE_LIMITS.get(key);
  if (!lim || typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (value < lim.min || value > lim.max) return false;
  return !Number.isInteger(lim.step) || Number.isInteger(value);
}

/** เดินตาม path 'a.b.0' ในโครง · ได้ { holder, last } หรือ null ถ้าไม่มีทาง */
function locate(root, path) {
  const parts = path.split('.');
  let holder = root;
  for (const p of parts.slice(0, -1)) { if (!isPlain(holder) || !(p in holder)) return null; holder = holder[p]; }
  const last = parts[parts.length - 1];
  return isPlain(holder) && typeof holder[last] === 'number' ? { holder, last } : null;
}
export const defaultOf = (key) => {
  const [section, ...rest] = key.split('.'), base = registry.get(section);
  const at = base && locate(base, rest.join('.'));
  return at ? at.holder[at.last] : undefined;
};

/** ผสานค่าทับ (บริสุทธิ์ ไม่แตะ localStorage) · คืนสำเนาแช่แข็งของ defaults */
export function mergeTuned(section, defaults, stored) {
  const out = copy(defaults);
  for (const [key, value] of Object.entries(isPlain(stored) ? stored : {})) {
    if (!key.startsWith(section + '.') || !valid(key, value)) continue;
    const at = locate(out, key.slice(section.length + 1));
    if (at) at.holder[at.last] = value;
  }
  return freeze(out);
}

export function loadTune() {
  try {
    const raw = globalThis.localStorage?.getItem(TUNE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return isPlain(data) && !Array.isArray(data) ? data : {};
  } catch { return {}; }
}
/** เก็บเฉพาะค่าที่ผ่านตรวจ · ว่างเปล่า = ลบคีย์ทิ้ง · คืน false ถ้าเขียนไม่ได้ */
export function saveTune(values) {
  try {
    const keep = Object.fromEntries(Object.entries(values).filter(([k, v]) => valid(k, v)));
    if (Object.keys(keep).length) globalThis.localStorage.setItem(TUNE_KEY, JSON.stringify(keep));
    else globalThis.localStorage.removeItem(TUNE_KEY);
    return true;
  } catch { return false; }
}

/** ครอบตารางใน config : tuned('RULE', { … }) */
export function tuned(section, defaults) {
  registry.set(section, freeze(copy(defaults)));
  return mergeTuned(section, defaults, loadTune());
}
