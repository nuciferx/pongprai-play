// ringRules.js — วงเวลาของงานยาว : งานไหนขึ้นวง คืบหน้าเท่าไร และเสร็จกี่โมงในเกม · ตรรกะล้วน
import { DAY_MIN } from './bodyRules.js';
import { RING_FROM, RING_VIEW } from './configRing.js';
import { RATE } from './timeRules.js';

const pad = (n) => String(n).padStart(2, '0');
/** งานที่มีชนิด (ไม่ใช่ท่าตีหรือขึ้นม้า) ที่ยาวพอ หรือขอวงเอง */
export const showsRing = (o) => !!o?.kind && !!o.anim && (o.ring ?? o.ms >= RING_FROM);
/** 0..1 : เต็มตรงจังหวะที่เกิดผล */
export const progressOf = ({ t, hitAt }) => Math.min(1, Math.max(0, t / hitAt));
/** เวลาในเกมตอนงานจบ นับจาก min (นาทีของวันตอนเริ่ม) → "14:20" */
export function endClock(min, { ms, min: extra = 0 }) {
  const end = Math.round((min + ms / 1000 * RATE + extra) / RING_VIEW.round) * RING_VIEW.round % DAY_MIN;
  return `${pad(Math.floor(end / 60))}:${pad(end % 60)}`;
}
