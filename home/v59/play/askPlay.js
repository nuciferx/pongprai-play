// askPlay.js — ของตรงหน้ามีแค่รูปมือ (คอมมีปุ่ม E) · กดแล้วจึงบอกว่าทำอะไรได้ : ทำได้อย่างเดียว = ลงมือเลย · หลายอย่างหรือกำลังจะออกจากที่นี่ = ขึ้นคำให้เลือกก่อน
import { MOW_KIND } from '../ch1/configMow.js';

/** ออกจากแผนที่ : ถามก่อนเสมอ กันกดพลาด */
const LEAVE = Object.freeze(['door', 'exit']);
const keyOf = (o) => `${o.kind}|${o.i}|${o.alt?.kind ?? ''}`;

/** quiet(o) = ปุ่มนี้เป็นของอาวุธหรืองานที่กำลังทำ ไม่ต้องถาม */
export function createAsk(quiet) {
  let key = '';
  /** ฟันหญ้าต้องฟันต่อเนื่องได้แม้มีกองหญ้าอยู่ข้างตัว จึงไม่ถาม */
  const needs = (o) => !!o && !quiet(o) && o.kind !== MOW_KIND && (!!o.alt || (!o.stop && LEAVE.includes(o.kind)));
  const open = (o) => !!o && key === keyOf(o);
  return {
    needs, open,
    /** กด E ครั้งแรกกับของที่ต้องเลือก = true (แสดงคำ ยังไม่ทำ) */
    ask(o) { if (!needs(o) || open(o)) { key = ''; return false; } key = keyOf(o); return true; },
    /** เดินพ้นไปแล้ว = เลิกถาม */
    watch(o) { if (key && !open(o)) key = ''; },
  };
}
