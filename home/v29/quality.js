// quality.js — ระดับคุณภาพภาพของเครื่องนี้ : อ่าน/เขียน localStorage · ไม่มีค่าที่เก็บ → เลือกตามชนิดจอ (QUALITY.touch / mouse)
import { QUALITY } from './config.js';

const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const touch = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

/** id ที่ผู้เล่นเลือกไว้ หรือ null ถ้ายังไม่เคยเลือก */
export function chosenQuality() {
  const id = store()?.getItem(QUALITY.key);
  return QUALITY.order.includes(id) ? id : null;
}
export const autoQuality = () => (touch() ? QUALITY.touch : QUALITY.mouse);
export const qualityId = () => chosenQuality() ?? autoQuality();
/** ค่าของระดับที่ใช้อยู่ { name, ratio, aa, shadow, near, grass } */
export const quality = () => QUALITY[qualityId()];
/** id = 'high'|'mid'|'low' เก็บไว้ · null = กลับไปเลือกตามจอ · คืน false ถ้าเก็บไม่ได้ */
export function setQuality(id) {
  const s = store();
  if (!s) return false;
  if (id === null) s.removeItem(QUALITY.key); else if (QUALITY.order.includes(id)) s.setItem(QUALITY.key, id);
  return true;
}
