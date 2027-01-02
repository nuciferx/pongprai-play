// craftBook.js — ข้อมูลหน้ารายละเอียดของหน้าทำของ : แปลงแผนจาก craftRules.js เป็นสิ่งที่จะขึ้นจอ · ตรรกะล้วน ไม่รู้จัก DOM
// sheet = { group, why, tag, minutes, ok, n, most, own, slots: [[{ id, name, have, near (อยู่บนพื้นกี่ชิ้น), n, on, short }]], keeps: [{ icon, name, ok }], notes: [{ text, miss }], ids, go, pin }
//   most = เพิ่มจำนวนได้ถึงกี่ชิ้น (0 = ทีละชิ้น) · slots = ช่องวัตถุดิบ แต่ละช่องมีตัวเลือกที่ใช้แทนกันได้
//   ids = วัตถุดิบทุกตัวของสูตร · pin = true/false จดไว้หรือยัง | null จดไม่ได้
import { repairTag } from './mendRules.js';
import { has } from '../bag.js';
import { ITEM } from '../config.js';
import { canCut, totalMin, wayOf } from './butcherRules.js';
import { BUTCHER_TEXT } from './configButcher.js';
import { BOOK_TEXT as T, CRAFT_TEXT, KNIFE, TOOL_NAME } from './configCraft.js';
import { canMake, minutesOf, namesOf, planOf, whereOf } from './craftRules.js';
import { lyingNear, reachable } from './reachRules.js';

const option = (g, s, id) => ({ id, name: ITEM[id], have: reachable(g, id), near: lyingNear(g, id), n: s.n, on: id === s.id, short: reachable(g, id) < s.n });
const orNames = (ids) => ids.map((id) => ITEM[id]).join(CRAFT_TEXT.or);

function slotNote(s, alt) {
  const ids = s.ids.includes(alt) ? [alt] : s.ids;
  if (s.state === 'miss') return { text: T.lack(orNames(ids), s.n - s.have, whereOf(ids)), miss: true };
  return s.mid ? { text: T.via(ITEM[s.id], s.n - s.have, namesOf(s.mid.raw)) } : null;
}
/** ทำรวดเดียวได้มากสุดกี่ชิ้นจากของที่มี */
function mostOf(g, r, alt) {
  if (!r.many) return 0;
  let n = 1;
  while (n < r.many && canMake(g, r, { n: n + 1, alt })) n++;
  return n;
}
function goLabel(r, plan, n) {
  if (!plan.ok) return T.short;
  if (r.out.mend) return r.action;
  if (r.out.place) return T.place;
  const mid = plan.slots.find((s) => s.mid);
  return mid ? T.chain(ITEM[mid.id], r.name) : T.make(r.name, n);
}
const keepsOf = (plan) => [
  ...plan.slots.filter((s) => s.keep).map((s) => ({ icon: s.id, name: ITEM[s.id], ok: s.state !== 'miss' })),
  ...plan.tools.map((t) => ({ icon: t.id, name: TOOL_NAME[t.id], ok: t.ok })),
];
const notesOf = (plan, alt) => [
  ...(plan.blocked ? [{ text: plan.blocked, miss: true }] : []),
  ...plan.slots.map((s) => slotNote(s, alt)).filter(Boolean),
  ...plan.tools.filter((t) => !t.ok).map((t) => ({ text: CRAFT_TEXT.tool(TOOL_NAME[t.id]), miss: true })),
];
export function recipeSheet(g, r, { n = 1, alt } = {}) {
  const plan = planOf(g, r, { n, alt }), out = Object.keys(T.tag).find((k) => r.out[k]);
  return {
    group: r.group, why: r.why, tag: r.out.mend ? repairTag(g, r) : T.tag[out], minutes: minutesOf(plan), ok: plan.ok,
    n, most: mostOf(g, r, alt), own: r.out.item ? has(g, r.out.item) : null,
    slots: plan.slots.filter((s) => !s.keep).map((s) => s.ids.map((id) => option(g, s, id))),
    keeps: keepsOf(plan), notes: notesOf(plan, alt), ids: plan.slots.flatMap((s) => s.ids), go: goLabel(r, plan, n), pin: r.out.mend ? null : g.pin === r.id,
  };
}
/** ชำแหละตัวที่หิ้วอยู่ · row = แถวจาก bagRows */
export function cutSheet(g, row) {
  const w = wayOf(row.id);
  return {
    group: 'food', why: BUTCHER_TEXT.gets(namesOf(Object.entries(w.out))), tag: T.tag.item, minutes: totalMin(w, g), ok: row.ok,
    n: 1, most: 0, own: null, slots: [[option(g, { id: w.from, n: 1 }, w.from)]],
    keeps: [{ icon: KNIFE, name: TOOL_NAME[KNIFE], ok: canCut(g) }], notes: row.sub.filter((l) => l.miss), ids: [w.from], go: row.ok ? row.label : T.short, pin: null,
  };
}
