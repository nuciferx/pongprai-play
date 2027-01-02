// junkRules.js — กติกากองขยะ : คุ้ยได้จำกัดต่อวัน วันใหม่มีของเติม ผลทวนซ้ำได้จากเซฟ · ตรรกะล้วน
// กองที่มี loot = ของมีเท่านั้น ถอดครบแล้วหมด (ซากรถ กองกลางทุ่ง)
// g.junk[กอง] = { day, n, total } : n = คุ้ยไปแล้วในวัน day · total = คุ้ยมาทั้งหมด · day ไม่ตรงกับ dayOf(g) = ของเติมแล้ว (เติมตอนเช้า)
import { rng } from '../animalWander.js';
import { add, gain, say } from '../bag.js';
import { findClothes, ownsClothes } from './clothesRules.js';
import { SLEEPBAG_TEXT } from './configHang.js';
import { JUNK, JUNK_FIRST, JUNK_KIND, JUNK_PILES, JUNK_TEXT } from './configJunk.js';
import { MATCH } from './configShop.js';
import { isLying } from './lootRules.js';
import { layDown } from './reachRules.js';
import { dayOf, hasTool } from './mode.js';
import { LOOT_EVENT, LOOT_TEXT, TOOL_KEY, WEAR_KEY } from '../play/configPack.js';

export const junkTotal = (g, id) => g.junk[id]?.total ?? 0;
const dugToday = (g, id) => (g.junk[id]?.day === dayOf(g) ? g.junk[id].n : 0);
const lootOf = (id) => JUNK_PILES[id]?.loot;
/** ยังไม่มี และไม่ได้กองรอเก็บอยู่ที่ไหน */
const needWear = (g, id) => !!id && !ownsClothes(g, id) && !isLying(g, WEAR_KEY + id), needTool = (g, id) => !!id && !hasTool(g, id) && !isLying(g, TOOL_KEY + id);
/** เสื้อผ้าหรือถุงนอนในซากที่ค้นเลยครั้งนั้นไปแล้วแต่ยังไม่ได้ (เซฟที่ค้นไว้ก่อนมีของพวกนี้) */
const missed = (g, id) => (lootOf(id) ?? []).slice(0, junkTotal(g, id)).filter((l) => needWear(g, l.wear) || needTool(g, l.tool));
/** ได้ของใช้ติดตัว → ข้อความ | null = มีอยู่แล้ว */
function findTool(g, tool) {
  if (!tool || hasTool(g, tool)) return null;
  g.tools[tool] = 1;
  return SLEEPBAG_TEXT.found;
}
export const digsLeft = (g, id) => (lootOf(id) ? Math.max(0, lootOf(id).length - junkTotal(g, id)) + missed(g, id).length : Math.max(0, JUNK.perDay - dugToday(g, id)));
const textOf = (id) => JUNK_PILES[id]?.text ?? JUNK_TEXT;
/** คำบอกเมื่อหมด : กองที่เติม = มาใหม่พรุ่งนี้ · ซาก = หมดเลย */
const emptyText = (id) => textOf(id).gone ?? JUNK_TEXT.tomorrow;
/** วงกันชนของกอง → [{ x, z, r }] */
export const circlesOf = ({ x, z, yaw, solid, along = [0] }) => along.map((k) => ({ x: x + Math.sin(yaw) * k, z: z + Math.cos(yaw) * k, r: solid }));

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
/** ของที่จะได้จากการคุ้ยครั้งถัดไป → { items: { [id]: n }, lights, wear? } · อย่างน้อยหนึ่งชิ้นเสมอ */
export function nextLoot(g, id) {
  const total = junkTotal(g, id);
  const sure = (lootOf(id) ?? JUNK_FIRST)[total];
  if (sure) return sure;
  if (lootOf(id)) return { ...missed(g, id)[0], items: {}, lights: 0 };
  const roll = rng(seedOf(id, dayOf(g), dugToday(g, id), total)), items = {};
  const n = 1 + (roll() < JUNK.second) + (roll() < JUNK.third);
  for (let k = 0; k < n; k++) { const item = pickOne(roll()); items[item] = (items[item] ?? 0) + 1; }
  return { items, lights: roll() < JUNK.matches ? JUNK.lights : 0 };
}

export function junkOffer(g, id) {
  const left = digsLeft(g, id), T = textOf(id);
  if (!left) return { label: T.dig, anim: null, ms: 0, stop: emptyText(id) };
  return { label: T.dig, anim: 'gather', tool: null, ms: JUNK.ms, min: JUNK.min, ring: true, hint: T.hint(left, JUNK.min) };
}
const count = (g, id) => { g.junk[id] = { day: dayOf(g), n: dugToday(g, id) + 1, total: junkTotal(g, id) + 1 }; };
/** คุ้ยครั้งเดียวได้ทุกอย่างที่กองมีตอนนี้ วางรวมไว้ที่ spot = { where, x, z } ให้เลือกเก็บ */
export function unearth(g, id, spot) {
  if (!digsLeft(g, id)) return [say(emptyText(id))];
  let drop = null;
  while (digsLeft(g, id)) {
    const { items, lights, wear, tool } = nextLoot(g, id);
    drop = layDown(g, spot, { ...items, [MATCH]: lights, ...(needWear(g, wear) ? { [WEAR_KEY + wear]: 1 } : {}), ...(needTool(g, tool) ? { [TOOL_KEY + tool]: 1 } : {}) }, { name: LOOT_TEXT.found[JUNK_KIND] });
    count(g, id);
  }
  return [{ type: JUNK_KIND, id, sound: 'dig' }, { type: LOOT_EVENT, drop }];
}
/** ท่าจบแล้ว : ตรวจโควตาซ้ำ แล้วให้ของกับนับครั้งพร้อมกัน */
export function dig(g, id) {
  if (!digsLeft(g, id)) return [say(emptyText(id))];
  const { items, lights, wear, tool } = nextLoot(g, id), dressed = wear ? findClothes(g, wear) : findTool(g, tool);
  count(g, id);
  g.lights += lights;
  const found = Object.entries(items).map(([item, n]) => { add(g, item, n); return gain(item, n); });
  const text = [dressed, lights ? JUNK_TEXT.matches(lights) : '', digsLeft(g, id) ? '' : emptyText(id)].filter(Boolean).join(' · ');
  return [{ type: JUNK_KIND, id, sound: 'dig' }, ...found, ...(text ? [say(text)] : [])];
}
