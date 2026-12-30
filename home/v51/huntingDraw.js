// huntingDraw.js — การง้างและเล็งที่หอกกับหินใช้ร่วมกัน : กดง้าง ตั้งจุดเล็ง ยกเลิก จุดตกถ้าปล่อยตอนนี้ และสถานะระหว่างง้างให้ภาพ · ตรรกะล้วน อยู่ในหน่วยความจำ ไม่เซฟ
// ง้าง 3 แบบ : auto (เป้าที่เลือก ครบ SPEAR.draw) · aim (เล็งเอง ระยะตามง้าง ปล่อยได้ตั้งแต่ AIM.minTicks) · fwd (ไม่มีเป้า ไปข้างหน้า ครบ SPEAR.draw) · ช่วยเล็งอยู่ที่ huntingAim.js
// env = { g, S, hero(), animal(id), animals() (ตัวที่จุดเล็งดูดเข้าหา), ready() ของอยู่ในมือไหม, ok(id) เป้าอัตโนมัติใช้ได้ไหม, hitFor(id) ระยะโดน, range?(ticks) ระยะไกลสุด }
import { AIM } from './configAim.js';
import { SPEAR } from './configHuntPlay.js';
import { rangeAt, resolveAim, resolveAuto } from './huntingAim.js';

export function createDraw(env) {
  const { g, S } = env, range = env.range ?? rangeAt;
  let draw = null;   // { id (เป้าอัตโนมัติ | null), mode, aim: {x,z}|null จุดเล็งดิบ, cancel, ticks }

  /** กดง้าง · free = 'aim' (เล็งเอง ไม่สนเป้า) | true (ไม่มีเป้าก็พุ่งไปข้างหน้า) | ไม่ใส่ (ต้องมีเป้า id ที่ใช้ได้) · true = รับ (ต้องว่างมือ ไม่ได้ขี่) */
  function down(id, free) {
    if (!env.ready() || draw || g.ride) return false;
    const auto = id != null && free !== 'aim' && env.ok(id);
    if (!auto && !free) return false;
    draw = { id: auto ? id : null, mode: auto ? 'auto' : free === 'aim' ? 'aim' : 'fwd', aim: null, cancel: false, ticks: 0 };
    return true;
  }
  /** ตั้งจุดเล็งดิบ p (ไม่ใส่ = คงเดิม) · mode 'aim' = ทิ้งเป้าอัตโนมัติ · cancel = ตอนนี้อยู่ในเขตยกเลิก (ปล่อยแล้วไม่พุ่ง) · false = ไม่ได้ง้างอยู่ */
  function aim(p, mode = 'aim', cancel = false) {
    if (!draw) return false;
    if (mode === 'aim') draw.id = null;
    draw.mode = mode; draw.cancel = cancel;
    if (p) draw.aim = { x: p.x, z: p.z };
    return true;
  }
  const cancel = () => { draw = null; };
  /** จุดตกของการง้างนี้ ถ้าปล่อยตอนนี้ → { x, z, id } | null (ง้างไม่ถึง เป้าหลุด ยกเลิก = ไม่พุ่ง) */
  function aimed(d, hero) {
    if (d.mode === 'auto') return d.ticks >= SPEAR.draw && env.ok(d.id) ? resolveAuto(S, hero, env.animal(d.id)) : null;
    if (d.cancel || !d.aim || d.ticks < (d.mode === 'aim' ? AIM.minTicks : SPEAR.draw)) return null;
    return resolveAim(S, env.animals(), hero, d.aim, range(d.ticks));
  }
  /** ปล่อย → { x, z, id, k (ง้างได้กี่ส่วน) } | null · เรียกซ้ำไม่ได้ผลซ้ำ */
  function release(hero) {
    const d = draw; draw = null;
    const to = d && !g.ride ? aimed(d, hero) : null;
    return to && { ...to, k: Math.min(1, d.ticks / SPEAR.draw) };
  }
  function tick() {
    if (!draw) return;
    if (g.ride || (draw.mode === 'auto' && !env.ok(draw.id))) draw = null; else if (draw.ticks < SPEAR.draw) draw.ticks++;
  }
  /** กำลังง้าง : เป้าอัตโนมัติ = จุดตกที่นำเป้าแล้ว · เล็งเอง = จุดตกหลังหนีบระยะ ดูดเข้าหาตัว และตัดที่จุดชน (ยกเลิกอยู่ = ไม่มีจุด) · lock = ตัวที่จุดเล็งดูดไว้ */
  function view(at, hero) {
    const base = { state: 'draw', draw: Math.min(1, draw.ticks / SPEAR.draw), id: draw.id, at, dir: { x: 0, y: 0, z: 1 }, hit: env.hitFor(draw.id), aiming: draw.mode !== 'auto' };
    if (!base.aiming) { const a = env.animal(draw.id), p = a && resolveAuto(S, hero, a); return { ...base, lock: draw.id, land: p ? { x: p.x, z: p.z } : null }; }
    const far = range(draw.ticks), p = draw.aim && !draw.cancel ? resolveAim(S, env.animals(), hero, draw.aim, far) : null;
    return { ...base, range: far, cancel: draw.cancel, lock: p?.id ?? null, land: p && { x: p.x, z: p.z } };
  }
  return { down, aim, cancel, release, tick, view, current: () => draw };
}
