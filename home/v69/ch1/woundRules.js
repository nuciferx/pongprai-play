// woundRules.js — กติกาบาดแผลของตัวเรา : โดนทำร้าย เลือดออก พันแผล พักฟื้น และตาย · ตรรกะล้วน
// g.fight = เปิดระบบ (ลิงก์ ?fight=1) · g.vit.life = ชีวิต 0–100 (ไม่มีช่อง = เต็ม) · g.vit.wound = { level, left: วินาทีที่เลือดยังออก, bound: พันแล้ว } | ไม่มี
// ตายจากแผลอย่างเดียว : หิว หนาว ง่วง และแรงหมด ไม่แตะชีวิต
import { add, gain, has, say } from '../bag.js';
import { LEVELS, WOUND as W, WOUND_ACT, WOUND_CLIP, WOUND_TEXT as T } from './configWound.js';
import { isChapter } from './mode.js';

export const fights = (g) => !!g.fight && isChapter(g);
export const lifeOf = (g) => (fights(g) ? g.vit.life ?? W.life : W.life);
export const isDead = (g) => lifeOf(g) <= 0;
export const isWeak = (g) => lifeOf(g) < W.weak;
export const woundOf = (g) => (fights(g) ? g.vit.wound ?? null : null);
export const bleeding = (g) => { const w = woundOf(g); return !!w && !w.bound && w.left > 0; };
/** ความเร็วเดินที่เหลือเพราะเจ็บ */
export const limpOf = (g) => (isWeak(g) ? W.limp : 1);
/** เพดานแรงจากแผล */
export function woundCap(g) {
  const w = woundOf(g);
  return w ? W.cap[w.bound ? 'bound' : 'open'][w.level] : W.life;
}
/** ซ่อมช่องที่เสียจากเซฟ */
export function fixWound(g) {
  const v = g.vit, w = v.wound, ok = w && Number.isInteger(w.level) && w.level >= 1 && w.level <= LEVELS && Number.isFinite(w.left);
  if (w && !ok) delete v.wound;
  if ('life' in v && !Number.isFinite(v.life)) delete v.life;
}

const lose = (g, n) => { g.vit.life = Math.max(0, lifeOf(g) - n); };
/** โดนสัตว์ kind ทำร้าย : แผลใหม่ทับแผลที่พันแล้ว · แผลเปิดอยู่ = เอาระดับที่ลึกกว่า เลือดเริ่มนับใหม่ → { level, immune } */
export function hurtBody(g, kind) {
  const hit = W.hit[kind] ?? W.hit.wolf, was = woundOf(g);
  lose(g, hit.life);
  if (!hit.level) return { level: 0, immune: hit.immune };
  g.vit.wound = { level: was && !was.bound ? Math.max(was.level, hit.level) : hit.level, left: W.bleed.secs, bound: false };
  return { level: g.vit.wound.level, immune: hit.immune };
}
/** เลือดออกไป dt วินาที · แบ่งกี่ก้อนก็ได้ผลเท่ากัน */
export function bleedStep(g, dt) {
  if (!bleeding(g) || isDead(g)) return;
  const w = g.vit.wound, span = Math.min(dt, w.left);
  w.left -= span; lose(g, W.bleed.rate[w.level] * span);
}

/** งานรักษาที่ทำได้ตอนนี้ในรูป offer · ไม่มีอะไรให้ทำ = null */
export function treatOffer(g) {
  const w = woundOf(g);
  if (!w || w.bound || isDead(g)) return null;
  const work = { anim: WOUND_CLIP.bind, tool: null, ring: true, once: true, halt: T.stop };
  if (has(g, 'cloth') >= W.bind.cloth) return { ...work, kind: WOUND_ACT.bind, label: T.bind, ms: W.bind.ms };
  return w.left > 0 ? { ...work, kind: WOUND_ACT.press, label: T.press, ms: W.press.ms } : null;
}
/** ท่าพันจบแล้ว · หยุดกลางคัน = ไม่ถูกเรียก จึงไม่เสียผ้า */
export function bind(g) {
  const w = woundOf(g);
  if (!w || w.bound || has(g, 'cloth') < W.bind.cloth) return [];
  add(g, 'cloth', -W.bind.cloth); w.bound = true; w.left = 0;
  return [gain('cloth', -W.bind.cloth), say(T.bound)];
}
export function press(g) {
  const w = woundOf(g);
  if (!w) return [];
  w.left = 0;
  return [say(T.pressed)];
}

/** หลับยาวหนึ่งครั้ง : แผลที่พันแล้วหาย · แผลเปิดตื้นลงหนึ่งระดับ · เลือดที่ค้างอยู่ตอนหลับไม่ทำให้ตาย */
export function healNight(g) {
  const w = woundOf(g);
  if (!fights(g) || isDead(g)) return;
  const lost = bleeding(g) ? W.bleed.rate[w.level] * w.left : 0, back = w && !w.bound ? W.night.open : W.night.bound;
  g.vit.life = Math.min(W.life, Math.max(1, lifeOf(g) - lost) + back);
  if (!w) return;
  if (w.bound || w.level === 1) delete g.vit.wound; else { w.level -= 1; w.left = 0; }
}
/** ปลอดภัยพอจะจำเป็นจุดย้อนกลับไหม */
export const isCalm = (g) => !bleeding(g) && !isWeak(g);
