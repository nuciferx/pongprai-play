// junkRules.js — กติกากองขยะ : คุ้ยได้จำกัดต่อวัน วันใหม่มีของเติม ผลทวนซ้ำได้จากเซฟ · ตรรกะล้วน
// g.junk[กอง] = { day, n, total } : n = คุ้ยไปแล้วในวัน day · total = คุ้ยมาทั้งหมด · day ไม่ตรงกับ dayOf(g) = ของเติมแล้ว (เติมตอนเช้า)
import { rng } from '../animalWander.js';
import { add, gain, say } from '../bag.js';
import { JUNK, JUNK_FIRST, JUNK_KIND, JUNK_TEXT } from './configJunk.js';
import { dayOf } from './mode.js';

export const junkTotal = (g, id) => g.junk[id]?.total ?? 0;
const dugToday = (g, id) => (g.junk[id]?.day === dayOf(g) ? g.junk[id].n : 0);
export const digsLeft = (g, id) => Math.max(0, JUNK.perDay - dugToday(g, id));

/** เลขตั้งต้นสุ่มจากชื่อกอง วัน ครั้งที่ของวัน และจำนวนที่คุ้ยมาทั้งหมด (FNV-1a) */
function seedOf(...parts) {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function pickOne(roll) {
  const list = Object.entries(JUNK.weight), sum = list.reduce((s, [, w]) => s + w, 0);
  let left = roll * sum;
  return (list.find(([, w]) => (left -= w) < 0) ?? list[0])[0];
}
/** ของที่จะได้จากการคุ้ยครั้งถัดไป → { items: { [id]: n }, lights } · อย่างน้อยหนึ่งชิ้นเสมอ */
export function nextLoot(g, id) {
  const total = junkTotal(g, id);
  if (JUNK_FIRST[total]) return JUNK_FIRST[total];
  const roll = rng(seedOf(id, dayOf(g), dugToday(g, id), total)), items = {};
  const n = 1 + (roll() < JUNK.second) + (roll() < JUNK.third);
  for (let k = 0; k < n; k++) { const item = pickOne(roll()); items[item] = (items[item] ?? 0) + 1; }
  return { items, lights: roll() < JUNK.matches ? JUNK.lights : 0 };
}

export function junkOffer(g, id) {
  const left = digsLeft(g, id);
  if (!left) return { label: JUNK_TEXT.dig, anim: null, ms: 0, stop: JUNK_TEXT.tomorrow };
  return { label: JUNK_TEXT.dig, anim: 'gather', tool: null, ms: JUNK.ms, min: JUNK.min, ring: true, hint: JUNK_TEXT.hint(left, JUNK.min) };
}
/** ท่าจบแล้ว : ตรวจโควตาซ้ำ แล้วให้ของกับนับครั้งพร้อมกัน */
export function dig(g, id) {
  if (!digsLeft(g, id)) return [say(JUNK_TEXT.tomorrow)];
  const { items, lights } = nextLoot(g, id);
  g.junk[id] = { day: dayOf(g), n: dugToday(g, id) + 1, total: junkTotal(g, id) + 1 };
  g.lights += lights;
  const found = Object.entries(items).map(([item, n]) => { add(g, item, n); return gain(item, n); });
  const text = [lights ? JUNK_TEXT.matches(lights) : '', digsLeft(g, id) ? '' : JUNK_TEXT.tomorrow].filter(Boolean).join(' · ');
  return [{ type: JUNK_KIND, id, sound: 'dig' }, ...found, ...(text ? [say(text)] : [])];
}
