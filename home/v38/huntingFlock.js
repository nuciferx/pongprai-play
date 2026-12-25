// huntingFlock.js — ตรรกะระดับฝูง (ไก่ป่า P · กวาง D) : ตัวเฝ้าผลัดกัน · ตัวหนึ่งหนี/โดนหอก = ทั้งฝูงหนีพร้อมกัน · ตัวหนึ่งจ้อง = เพื่อนรับข่าว (กวาง)
// ไม่รู้จัก DOM Three และไม่สุ่ม · สมองรายตัวอยู่ที่ huntingBrain.js (ไฟล์นี้ตั้งค่า a.guard และเตรียมข่าวให้ T ของรอบถัดไป)
// w = สถานะโลก { specs, v (.animals .flocks), news:{ flee:Set(id), alert:Map(id→{x,z}) }, latch:Set(flock) } · ฝูงของสเปก = sp.flock
import { FLOCK, SENSE } from './configHuntPlay.js';
import { STATE } from './huntingBrain.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DUTY = Math.round(FLOCK.duty * 60);
const IDLE_STATES = [STATE.hide, STATE.flee, STATE.taken];

export const newNews = () => ({ flee: new Set(), alert: new Map() });
/** สมาชิกฝูงที่ spec นี้อยู่ (ไม่รวมตัวเอง) */
const mates = (w, sp) => w.specs.filter((o) => o.flock === sp.flock && o.id !== sp.id);
const animalOf = (w, sp) => w.v.animals[sp.id];

/** ตัวนับเวรยามของฝูง (ในเซฟ v.flocks[ชื่อฝูง].t = tick ที่ฝูงกินอยู่สะสม) */
function counter(w, flock) {
  const f = (w.v.flocks[flock] = w.v.flocks[flock] && Number.isFinite(w.v.flocks[flock].t) ? w.v.flocks[flock] : { t: 0 });
  return f;
}
/** ก่อน tick : เลือกตัวเฝ้าของแต่ละฝูงที่มียาม · เหลือตัวเดียว (หรือไม่มี) = ไม่มียาม กลับรอบกินปกติ */
export function assignGuards(w) {
  for (const flock of new Set(w.specs.filter((sp) => sp.def.guard && sp.flock).map((sp) => sp.flock))) {
    const live = w.specs.filter((sp) => sp.flock === flock && animalOf(w, sp).state !== STATE.taken).sort((p, q) => (p.id < q.id ? -1 : 1)), f = counter(w, flock);
    if (live.some((sp) => animalOf(w, sp).state === STATE.feed)) f.t++;
    const guard = live.length > 1 ? live[Math.floor(f.t / DUTY) % live.length].id : null;
    for (const sp of w.specs) if (sp.flock === flock) animalOf(w, sp).guard = sp.id === guard;
    if (live.every((sp) => animalOf(w, sp).A < SENSE.suspectOff)) w.latch.delete(flock);
  }
}

/** เพื่อนที่ยังรับข่าวได้ : อยู่ในระยะ และไม่ได้หนี/หลบ/ถูกล่า */
const hearing = (w, sp, from) => mates(w, sp).filter((o) => { const a = animalOf(w, o); return !IDLE_STATES.includes(a.state) && dist(a, from) <= FLOCK.radius; });

/** ตัวหนึ่งโดนหอก : ทั้งฝูงหนีพร้อมกันรอบถัดไป */
export function alarm(w, id) {
  const sp = w.byId.get(id);
  if (!sp?.flock) return;
  for (const o of hearing(w, sp, animalOf(w, sp))) w.news.flee.add(o.id);
}
/** หลังสมองทุกตัวใน tick : เหตุการณ์ flee → ทั้งฝูงหนี · alert (ชนิดที่ส่งข่าว) → เพื่อน +A หนึ่งครั้งต่อฝูงจนสงบ ไม่ส่งต่อเป็นลูกโซ่ */
export function spread(w, events) {
  for (const e of events) {
    const sp = w.byId.get(e.id);
    if (!sp?.flock) continue;
    const src = animalOf(w, sp);
    if (e.type === 'flee') for (const o of hearing(w, sp, src)) w.news.flee.add(o.id);
    else if (e.type === 'alert' && sp.def.alertNews && !w.latch.has(sp.flock)) {
      w.latch.add(sp.flock);
      for (const o of hearing(w, sp, src)) w.news.alert.set(o.id, { x: src.x, z: src.z });
    }
  }
}
