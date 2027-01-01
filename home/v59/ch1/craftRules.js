// craftRules.js — กติกาทำของ : สูตรที่รู้ ของที่มีต่อที่ต้องใช้ และผลเมื่อท่าจบ (หักของกับได้ของพร้อมกัน) · ตรรกะล้วน
// ตัววาง (out.place) ใช้ canMake ก่อนเริ่มวาง แล้วเรียก pay เมื่อท่าวางจบ : pay หักครบหรือไม่หักเลย
import { needsRepair, repairs, restore, strapsWorn, useBlade } from './mendRules.js';
import { add, gain, has, say } from '../bag.js';
import { isOutside } from '../play/packRules.js';
import { MEND_TEXT } from './configMend.js';
import { ITEM } from '../config.js';
import { CRAFT_EVENT, CRAFT_MAKE, CRAFT_PIN, CRAFT_TEXT, FIND_AT, KNIFE, RECIPES, TOOL_NAME } from './configCraft.js';
import { hasTool } from './mode.js';
import { RATE } from './timeRules.js';

const LIST = Object.freeze(Object.entries(RECIPES).map(([id, r]) => Object.freeze({ id, ...r })));
export const recipeOf = (id) => LIST.find((r) => r.id === id) ?? repairs.find((r) => r.id === id) ?? null;

const slots = (pile, keep) => Object.entries(pile ?? {}).map(([ids, n]) => ({ ids: ids.split('|'), n, keep }));
const slotsOf = (r) => [...slots(r.use, false), ...slots(r.need?.bag, true)];
/** ของกลางที่ขาด short ชิ้น ทำให้ในตัวได้ไหม (ชั้นเดียว เช่น เชือกจากหญ้าแห้ง) → { recipe, runs, raw } | null */
function midOf(left, id, short) {
  const recipe = LIST.find((r) => r.out.item === id && !r.need);
  if (!recipe) return null;
  const runs = Math.ceil(short / recipe.out.n), raw = Object.entries(recipe.use).map(([k, n]) => [k, n * runs]);
  return raw.every(([k, n]) => (left[k] ?? 0) >= n) ? { recipe, runs, raw } : null;
}
/** เลือกของให้หนึ่งช่องจากที่เหลือใน left แล้วหักออก · alt = ตัวที่ผู้เล่นเลือกเอง · state : have | via (ทำของกลางให้) | miss */
function fill(left, s, alt, direct) {
  const ids = s.ids.includes(alt) ? [alt] : s.ids, have = (id) => left[id] ?? 0;
  const ready = ids.find((id) => have(id) >= s.n), mids = ready || s.keep || direct ? [] : ids.map((id) => [id, midOf(left, id, s.n - have(id))]);
  const [viaId, mid] = mids.find(([, m]) => m) ?? [], id = ready ?? viaId ?? ids[0];
  const slot = { ...s, id, have: have(id), state: ready ? 'have' : mid ? 'via' : 'miss', mid: mid ?? null };
  if (slot.state === 'miss' || s.keep) return slot;
  left[id] = have(id) - s.n + (mid ? mid.runs * mid.recipe.out.n : 0);
  for (const [k, n] of mid?.raw ?? []) left[k] -= n;
  return slot;
}
/** แผนทำสูตร r จำนวน n ชิ้นจากของที่มีตอนนี้ → { slots, tools, left (กระเป๋าหลังหัก), ok, ms, min } */
export function planOf(g, r, { n = 1, alt } = {}) {
  const left = { ...g.bag };
  const slots = slotsOf(r).map((s) => fill(left, s.keep ? s : { ...s, n: s.n * n }, alt, !!r.out.mend));
  const tools = (r.need?.tools ?? []).map((id) => ({ id, ok: hasTool(g, id) }));
  const extra = (key) => slots.reduce((sum, s) => sum + (s.mid ? s.mid.recipe[key] * s.mid.runs : 0), 0);
  const blocked = isOutside(r.out.item) && strapsWorn(g) ? MEND_TEXT.blocked : null;
  const valid = !r.out.mend || (n === 1 && needsRepair(g, r.out.mend));
  return { slots, tools, left, blocked, ok: valid && !blocked && slots.every((s) => s.state !== 'miss') && tools.every((t) => t.ok), ms: r.ms * n + extra('ms'), min: r.min * n + extra('min') };
}
export const canMake = (g, r, opts) => planOf(g, r, opts).ok;
const owned = (g, r) => !!r.out.tool && hasTool(g, r.out.tool);
/** สูตรที่ขึ้นในหน้าทำของ : รู้แล้ว และไม่ใช่เครื่องมือที่มีอยู่แล้ว */
export const recipesOf = (g) => LIST.filter((r) => g.known[r.id] && !owned(g, r));

/** งานซ่อมแสดงในสมุดโดยไม่ต้องเรียนสูตร */
export const bookRecipes = (g) => [...recipesOf(g), ...repairs.filter((r) => needsRepair(g, r.out.mend))];

/** จำสูตรที่วัตถุดิบหลักอยู่ในกระเป๋า → id ของสูตรที่เพิ่งรู้ */
export function learn(g) {
  const fresh = LIST.filter((r) => !g.known[r.id] && r.key.some((id) => has(g, id))).map((r) => r.id);
  for (const id of fresh) g.known[id] = 1;
  return fresh;
}

export const whereOf = (ids) => [...new Set(ids.map((k) => FIND_AT[k]).filter(Boolean))].join(CRAFT_TEXT.or);
export const namesOf = (pairs) => pairs.map(([id, n]) => `${ITEM[id]} ${n}`).join(' ');
function slotLine(s) {
  const miss = s.state === 'miss', name = miss ? s.ids.map((k) => ITEM[k]).join(CRAFT_TEXT.or) : ITEM[s.id];
  const tail = miss ? whereOf(s.ids) : s.mid ? CRAFT_TEXT.via(namesOf(s.mid.raw)) : s.keep ? CRAFT_TEXT.keep : '';
  return { text: `${name} ${s.have}/${s.n}${tail ? ` · ${tail}` : ''}`, miss };
}
const ROUND = 5;
/** นาทีในเกมที่ผู้เล่นเสียจริง : ระหว่างเล่นท่า + ที่เดินเพิ่มตอนจบ (ปัดทีละ 5) */
export const minutesOf = (r) => Math.max(ROUND, Math.round((r.min + r.ms / 1000 * RATE) / ROUND) * ROUND);
/** บรรทัดของสูตรในหน้าทำของ : [{ text, miss } | { text, note }] */
export function linesOf(g, r, opts) {
  const plan = planOf(g, r, opts);
  return [
    ...(plan.blocked ? [{ text: plan.blocked, miss: true }] : []),
    ...plan.slots.map(slotLine),
    ...plan.tools.map(({ id, ok }) => ({ text: CRAFT_TEXT.tool(TOOL_NAME[id] ?? id), miss: !ok })),
    { text: CRAFT_TEXT.time(minutesOf(plan)), note: true },
  ];
}

/** งานของสูตรในรูป offer (ผ่าน press ของ siteMain.js) · ring = ขึ้นวงเวลา · halt = เดินหรือ Esc หยุดมือได้ */
/** work = { ms, min } จาก planOf (รวมเวลาทำของกลางและจำนวนชิ้น) · opts = { n, alt } ที่เลือกในหน้าทำของ */
export const craftOffer = (r, work = r, opts = {}) => ({ kind: CRAFT_MAKE, i: r.id, label: r.name, anim: r.anim, tool: null, ms: work.ms, min: work.min, ring: true, halt: CRAFT_TEXT.stop, ...opts });
/** สูตรที่จบด้วยการวาง : ยังไม่หักของ */
export const placeEvent = (r) => ({ type: CRAFT_EVENT.place, kind: r.out.place, recipe: r.id });

/** หักของตามแผน → เหตุการณ์ gain ติดลบ · ของไม่ครบ = null ไม่หักอะไร · สูตรที่จดไว้ทำแล้ว = เลิกจด */
export function pay(g, r, opts) {
  const { ok, left } = planOf(g, r, opts);
  if (!ok) return null;
  if (g.pin && g.pin === r.id) delete g.pin;
  const changed = Object.keys(left).map((id) => [id, left[id] - has(g, id)]).filter(([, n]) => n);
  return changed.map(([id, n]) => { add(g, id, n); return gain(id, n); });
}
function give(g, { tool, item, n }, times) {
  if (tool) { g.tools[tool] = 1; return { type: CRAFT_EVENT.tool, id: tool, sound: 'build' }; }
  add(g, item, n * times); return gain(item, n * times);
}
/** ท่าจบ : ตรวจซ้ำ แล้วหักของกับให้ของพร้อมกัน */
export function make(g, id, { n = 1, alt } = {}) {
  const r = recipeOf(id);
  if (!r || r.out.place || owned(g, r)) return [];
  const paid = pay(g, r, { n, alt });
  if (paid && r.out.mend) { restore(g, r.out.mend); return [...paid, say(r.done)]; }
  if (paid && r.need?.tools?.includes(KNIFE)) useBlade(g, KNIFE);
  return paid ? [...paid, give(g, r.out, n), ...(r.done ? [say(r.done)] : [])] : [say(CRAFT_TEXT.short)];
}

/* ---------- จดไว้ : สูตรเดียวที่กำลังหาของ (ไม่มีช่อง g.pin = ไม่ได้จด) ---------- */
export const pinOffer = (r) => ({ kind: CRAFT_PIN, i: r.id, label: r.name, anim: null, ms: 0 });
export function togglePin(g, id) {
  if (g.pin === id) delete g.pin; else if (recipeOf(id)) g.pin = id;
  return [];
}
/** ของที่ต้องหาให้สูตรที่จดไว้ → { name, ok, items: [{ icon, name, have, n, ok }] } | null */
export function pinOf(g) {
  const r = g.pin && recipeOf(g.pin);
  if (!r || owned(g, r)) return null;
  const { slots, tools, ok } = planOf(g, r);
  return { name: r.name, ok, items: [
    ...slots.map((s) => ({ icon: s.id, name: ITEM[s.id], have: Math.min(s.have, s.n), n: s.n, ok: s.state !== 'miss' })),
    ...tools.map((t) => ({ icon: t.id, name: TOOL_NAME[t.id], have: t.ok ? 1 : 0, n: 1, ok: t.ok })),
  ] };
}
