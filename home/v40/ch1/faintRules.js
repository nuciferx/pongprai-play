// faintRules.js — เตือนและสลบของบทที่ 1 : เตือนเมื่ออิ่ม อุ่น ง่วงต่ำ · ง่วงหมดเท่านั้นที่หลับไปเอง (หิวกับหนาวหมดไม่สลบ) ตื่นที่เดิม เสียเวลากับของบางส่วน · แรงหมดไม่สลบ · ตรรกะล้วน
// g.vit.warned = { [หลอด]: นาทีสัมบูรณ์ที่เตือน } · g.vit.woke = { why, lost: { [id]: n } } รอบอกผู้เล่นหลังตื่น (อ่านแล้วลบ) · สองช่องนี้มีเฉพาะตอนใช้
import { ITEM } from '../config.js';
import { add, has } from '../bag.js';
import { clockOf } from './bodyRules.js';
import { BARS, BODY, BODY_TEXT as T, DOZE_BARS, FAINT_LOSE } from './configBody.js';
import { sleepMinutes } from './timeRules.js';

const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;

/** เรียกหลังเวลาเดินทุกครั้ง (รายเฟรม) → { warn: หลอดที่เพิ่งเตือน } | { faint: 'wake' ง่วงหมด } | null · เตือนหลอดละครั้งต่อรอบ และเตือนก่อนสลบเสมอ */
export function bodyAlarm(g) {
  const v = g.vit, warned = v.warned ??= {}, now = clockOf(g);
  for (const id of BARS) if (id in warned && v[id] >= BODY.warn[id] + BODY.rearm) delete warned[id];
  const out = DOZE_BARS.find((id) => v[id] <= 0 && id in warned && now - warned[id] >= BODY.grace);
  if (out) return { faint: out };
  const low = BARS.find((id) => v[id] <= BODY.warn[id] && !(id in warned));
  if (!low) return null;
  warned[low] = now;
  return { warn: low };
}

/** กลุ่มละราว 1 ใน 4 : มีชิ้นเดียวไม่เสีย มีสองชิ้นขึ้นไปเสียอย่างน้อยหนึ่ง · หยิบจากกองที่มากที่สุดก่อน */
function loseFrom(g, ids, lost) {
  const total = ids.reduce((s, id) => s + has(g, id), 0);
  let n = total < 2 ? 0 : Math.max(1, Math.round(total * BODY.faint.lose));
  for (; n > 0; n--) {
    const id = ids.reduce((a, b) => (has(g, b) > has(g, a) ? b : a));
    add(g, id, -1); lost[id] = (lost[id] ?? 0) + 1;
  }
}
/** สลบ ณ จุด at เพราะ why (หลอดใน BARS หรือ HURT) : เวลาหาย ของหายถาวร ทุกหลอดไม่ต่ำกว่าค่าพื้น → เหตุการณ์เช้าที่ผ่านไป */
export function blackout(g, at, why) {
  const F = BODY.faint, lost = {};
  const { events } = sleepMinutes(g, F.hours * 60, at, { wake: 0 });
  for (const ids of Object.values(FAINT_LOSE)) loseFrom(g, ids, lost);
  for (const id of BARS) g.vit[id] = Math.max(g.vit[id], F[id]);
  g.vit.warned = {}; g.vit.woke = { why, lost };
  return events;
}
/** ข้อความหลังตื่น (ครั้งเดียว) · ไม่ได้เพิ่งสลบ = null */
export function wokeText(g) {
  const woke = g.vit.woke;
  if (!woke) return null;
  delete g.vit.woke;
  const lost = Object.entries(woke.lost).map(([id, n]) => `${ITEM[id]} ${n}`).join(' ');
  return `${T.woke[woke.why]} ${T.since} ${hhmm(g.min)} · ${lost ? `${T.lost} : ${lost}` : T.kept}`;
}
