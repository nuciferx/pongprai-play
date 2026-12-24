// craftRules.js — กติกาทำของ : สูตรที่รู้ ของที่มีต่อที่ต้องใช้ และผลเมื่อท่าจบ (หักของกับได้ของพร้อมกัน) · ตรรกะล้วน
// ตัววาง (out.place) ใช้ canMake ก่อนเริ่มวาง แล้วเรียก pay เมื่อท่าวางจบ : pay หักครบหรือไม่หักเลย
import { add, gain, has, say } from '../bag.js';
import { ITEM, RULE } from '../config.js';
import { CRAFT_EVENT, CRAFT_MAKE, CRAFT_TEXT, FIND_AT, RECIPES, TOOL_NAME } from './configCraft.js';
import { hasTool } from './mode.js';

const LIST = Object.freeze(Object.entries(RECIPES).map(([id, r]) => Object.freeze({ id, ...r })));
export const recipeOf = (id) => LIST.find((r) => r.id === id) ?? null;

const slots = (pile, keep) => Object.entries(pile ?? {}).map(([ids, n]) => ({ ids: ids.split('|'), n, keep }));
const slotsOf = (r) => [...slots(r.use, false), ...slots(r.need?.bag, true)];
/** ของที่จะหยิบมาใช้ในช่องนี้ : ตัวแรกที่มีพอ · ไม่มี = undefined */
const chosen = (g, s) => s.ids.find((id) => has(g, id) >= s.n);

export const canMake = (g, r) => slotsOf(r).every((s) => chosen(g, s)) && (r.need?.tools ?? []).every((id) => hasTool(g, id));
const owned = (g, r) => !!r.out.tool && hasTool(g, r.out.tool);
/** สูตรที่ขึ้นในหน้าทำของ : รู้แล้ว และไม่ใช่เครื่องมือที่มีอยู่แล้ว */
export const recipesOf = (g) => LIST.filter((r) => g.known[r.id] && !owned(g, r));

/** จำสูตรที่วัตถุดิบหลักอยู่ในกระเป๋า → id ของสูตรที่เพิ่งรู้ */
export function learn(g) {
  const fresh = LIST.filter((r) => !g.known[r.id] && r.key.some((id) => has(g, id))).map((r) => r.id);
  for (const id of fresh) g.known[id] = 1;
  return fresh;
}

function slotLine(g, s) {
  const id = chosen(g, s), have = Math.max(...s.ids.map((k) => has(g, k))), miss = !id;
  const name = id ? ITEM[id] : s.ids.map((k) => ITEM[k]).join(CRAFT_TEXT.or), where = [...new Set(s.ids.map((k) => FIND_AT[k]).filter(Boolean))].join(CRAFT_TEXT.or);
  const tail = miss ? where : s.keep ? CRAFT_TEXT.keep : '';
  return { text: `${name} ${have}/${s.n}${tail ? ` · ${tail}` : ''}`, miss };
}
const ROUND = 5;
/** นาทีในเกมที่ผู้เล่นเสียจริง : ระหว่างเล่นท่า + ที่เดินเพิ่มตอนจบ (ปัดทีละ 5) */
export const minutesOf = (r) => Math.max(ROUND, Math.round((r.min + r.ms / 1000 * RULE.dayMinPerSec) / ROUND) * ROUND);
/** บรรทัดของสูตรในหน้าทำของ : [{ text, miss } | { text, note }] */
export const linesOf = (g, r) => [
  ...slotsOf(r).map((s) => slotLine(g, s)),
  ...(r.need?.tools ?? []).map((id) => ({ text: CRAFT_TEXT.tool(TOOL_NAME[id] ?? id), miss: !hasTool(g, id) })),
  { text: CRAFT_TEXT.time(minutesOf(r)), note: true },
];

/** งานของสูตรในรูป offer (ผ่าน press ของ siteMain.js) · ring = ขึ้นวงเวลา · halt = เดินหรือ Esc หยุดมือได้ */
export const craftOffer = (r) => ({ kind: CRAFT_MAKE, i: r.id, label: r.name, anim: r.anim, tool: null, ms: r.ms, min: r.min, ring: true, halt: CRAFT_TEXT.stop });
/** สูตรที่จบด้วยการวาง : ยังไม่หักของ */
export const placeEvent = (r) => ({ type: CRAFT_EVENT.place, kind: r.out.place, recipe: r.id });

/** หักของตามสูตร → เหตุการณ์ gain ติดลบ · ของไม่ครบ = null ไม่หักอะไร */
export function pay(g, r) {
  if (!canMake(g, r)) return null;
  return slotsOf(r).filter((s) => !s.keep).map((s) => { const id = chosen(g, s); add(g, id, -s.n); return gain(id, -s.n); });
}
function give(g, { tool, item, n }) {
  if (tool) { g.tools[tool] = 1; return { type: CRAFT_EVENT.tool, id: tool, sound: 'build' }; }
  add(g, item, n); return gain(item, n);
}
/** ท่าจบ : ตรวจซ้ำ แล้วหักของกับให้ของพร้อมกัน */
export function make(g, id) {
  const r = recipeOf(id);
  if (!r || r.out.place || owned(g, r)) return [];
  const paid = pay(g, r);
  return paid ? [...paid, give(g, r.out), ...(r.done ? [say(r.done)] : [])] : [say(CRAFT_TEXT.short)];
}
