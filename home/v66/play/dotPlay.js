// dotPlay.js — คอม : ตัวชี้เป็นจุดขาว วางบนของที่อยู่ใกล้พอจะลงมือได้ แล้วจึงขึ้นคำว่าทำอะไรได้ · F และ R ทำกับชิ้นที่จุดทับอยู่เท่านั้น
// จุดเป็นตัวชี้ของเบราว์เซอร์ (ui/play.css) จึงไม่ช้ากว่ามือ · body[data-dot] = จุดอยู่บนของที่ทำได้
import { offerAt } from '../rules.js';
import { DOT } from './configPlay.js';
import { pickAt } from './pointPick.js';

const IDLE_JOB = Object.freeze(['fish', 'cook']);   // IDLE_JOB = ข้อเสนอที่ huntingInput.js เติมให้เองเพราะยืนใกล้
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** → { offer() ทุกเฟรม, aimed() = ชิ้นที่จุดทับ | null, at() = ตำแหน่งจุดบนจอ } */
export function createDot(m) {
  const { g, hero, v } = m, canvas = v.renderer.domElement;
  let mouse = null, over = false, aimed = null;
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mouse = [e.clientX, e.clientY]; over = e.target === canvas; }, true);
  document.addEventListener('pointerleave', () => { over = false; });

  /** ข้อเสนอของชิ้นนี้เมื่อหันหน้าไปหา */
  const offerOf = (t) => (t.offer ? t.offer(hero.at) : offerAt(g, [t], hero.at, Math.atan2(t.x - hero.at.x, t.z - hero.at.z), m.join.table));
  /** ของที่ไม่อยู่ในรายการแตะ : กองไฟประจำลาน และม้าที่ขี่อยู่ (ลงม้า) */
  function extra() {
    const out = [], cook = m.rules.cooking, camp = m.S.camp;
    if (cook && camp) out.push({ kind: 'camp', x: camp.x, z: camp.z, r: DOT.camp, offer: cook.offer });
    if (g.ride === 'horse') out.push({ kind: 'horse', x: hero.at.x, z: hero.at.z, r: DOT.mount, offer: () => m.beasts.offer(null) });
    return out;
  }
  function look() {
    if (!mouse || !over || m.shut()) return null;
    const offers = new Map(), ready = (t) => {
      if (t.mute) return true;   // คนบังของข้างหลัง
      if (gap(t, hero.at) - t.r > DOT.near) return false;
      const o = offerOf(t); if (o) offers.set(t, o);
      return !!o;
    };
    const { thing } = pickAt(m, ...mouse, ready, DOT.slack, extra());
    if (!thing || thing.mute) return null;
    const offer = offers.get(thing) ?? offerOf(thing);   // น้ำไม่ผ่าน ready
    return offer && { thing, offer: { kind: thing.kind, i: thing.i, at: thing, ...offer } };
  }
  /** ให้กติกาของทุ่งตัดสินว่าตอนนี้ลงมือได้ไหม (กำลังสู้ เล็ง ถูกล่า ตกปลาอยู่) โดยไม่ให้ของที่แค่ยืนใกล้มาแทนชิ้นที่ชี้ */
  function judged(o) {
    const own = !!o && IDLE_JOB.includes(o.kind), r = m.live.offer(own ? null : o), { fishing, cooking } = m.rules;
    const working = [fishing, cooking].some((job) => job && job.state.mode !== 'idle');
    if (!r || working || !IDLE_JOB.includes(r.kind)) return r;
    return own ? (r.kind === o.kind ? r : null) : o;
  }
  function offer() {
    aimed = look();
    let o = aimed?.offer ?? null;
    if (o?.act === 'mount') hero.prepareAct?.();   // โหลดคลิปขึ้นม้ารอไว้
    if (g.ride === 'horse') o = m.beasts.offer(o?.kind === 'beast' ? null : o);
    return m.live ? judged(o) : o;
  }
  return { offer, aimed: () => aimed?.thing ?? null, at: () => mouse };
}
