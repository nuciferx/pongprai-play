// saveStore.js — ที่เก็บเซฟของเครื่อง : อ่าน เขียน ล้าง สำรอง · เป็นที่เดียวที่แตะ localStorage ของเซฟ
// <คีย์>-backup-v<รุ่น> = ก้อนก่อนย้ายรุ่นหรือก่อนซ่อม · <คีย์>-broken = ก้อนที่อ่านไม่ได้ · ช่องที่มีของอื่นอยู่แล้วไม่ถูกทับ ใช้ -2 -3 ต่อไป
// locked = ก้อนหลักห้ามเขียนทับ (มาจากรุ่นใหม่กว่า หรือเก็บสำเนาก้อนเสียไม่สำเร็จ) → รอบนี้เซฟลง sessionStorage พอให้ข้ามแผนที่ได้
import { readSave } from '../rules.js';
import { SAVE_FAIL, SAVE_TAG, SAVE_TEXT, SAVE_VERSION } from './configSave.js';
import { saveKey } from './saveKey.js';

const LOCAL = 'localStorage', SESSION = 'sessionStorage';
let locked = false;

function read(area, key) { try { return globalThis[area].getItem(key); } catch { return null; } }
function write(area, key, text) { try { globalThis[area].setItem(key, text); return true; } catch { return false; } }

/** เก็บสำเนาในช่องว่างแรก · มีก้อนเดียวกันอยู่แล้ว = สำเร็จ · คืน false เมื่อเขียนไม่ได้ */
function keepCopy(tag, text) {
  const base = `${saveKey()}-${tag}`;
  for (let n = 1; ; n++) {
    const key = n > 1 ? `${base}-${n}` : base, old = read(LOCAL, key);
    if (old === text) return true;
    if (old === null) return write(LOCAL, key, text);
  }
}
/** ก้อนหลักใช้ไม่ได้ : เก็บไว้ก่อน แล้วเล่นต่อจากเซฟชั่วคราวของแท็บนี้ถ้ามี */
function rescue(raw, why, P) {
  const kept = why === SAVE_FAIL.broken && keepCopy(SAVE_TAG.broken, raw);
  locked = !kept;
  const saved = readSave(read(SESSION, saveKey()), P).saved;
  const notice = why === SAVE_FAIL.newer ? SAVE_TEXT.newer : kept ? SAVE_TEXT.broken : SAVE_TEXT.brokenFull;
  return { saved, notice: saved ? null : notice };
}
/** เปิดเซฟของลิงก์นี้ → { saved: { g, hero, camYaw } | null (เริ่มใหม่), notice: { title, text } | null } */
export function loadSave(P) {
  const raw = read(LOCAL, saveKey()), r = readSave(raw, P);
  locked = false;
  if (r.why === SAVE_FAIL.empty) return { saved: null, notice: null };
  if (!r.saved) return rescue(raw, r.why, P);
  if (r.from < SAVE_VERSION || r.fixed.length) keepCopy(SAVE_TAG.backup + r.from, raw);   // สำรองไม่ได้ก็เล่นต่อ : ก้อนที่ย้ายแล้วยังมีของครบ
  return { saved: r.saved, notice: null };
}
const area = () => (locked ? SESSION : LOCAL);
/** คืน false เมื่อเครื่องปิดที่เก็บหรือเต็ม : เล่นต่อได้ แค่ไม่จำ */
export const putSave = (text) => write(area(), saveKey(), text);
/** จุดย้อนกลับเมื่อตาย : สำเนาเซฟล่าสุดตอนที่ยังปลอดภัย (<คีย์>-safe) */
const safeKey = () => `${saveKey()}-${SAVE_TAG.safe}`;
export const putSafe = (text) => write(area(), safeKey(), text);
export const readSafe = () => read(area(), safeKey());
/** เริ่มใหม่ทั้งหมด : ล้างก้อนที่กำลังเล่น · สำเนาสำรองและก้อนที่ล็อกไว้ยังอยู่ */
export function clearSave() { try { globalThis[area()].removeItem(saveKey()); globalThis[area()].removeItem(safeKey()); } catch { /* ที่เก็บถูกปิด */ } }
