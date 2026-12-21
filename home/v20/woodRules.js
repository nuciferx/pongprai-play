// woodRules.js — กติการอบนอกของงานไม้ : ตัดได้ไหม (โควตา ระยะ) · งอกใหม่ · สถานะในเซฟ · ย้ายเซฟ v2 → v3 (ไม่แตะ DOM / three / forestPlan)
// สถานะในเซฟ g.wild.cut = { [ดัชนีต้นไม้]: { p, c, s, d } } เก็บเฉพาะต้นที่ถูกแตะ
//   p = จังหวะที่ทำแล้ว · c = ทางที่เลือกตอนตัดท่อน · s = ท่อนสั้นที่ผ่าแล้ว · d = วันที่ตัดจบ (ไม่มี = ยังตัดไม่จบ)
import { REGROW, WOOD_RULE } from './configWood.js';
import { blockedBy, classOf, fresh } from './treeWork.js';

/** สถานะต้นจากวัน : 'standing' ยังไม่จบ/ไม่ถูกแตะ · 'stump' ตอ · 'sapling' กล้า · 'grown' โตเต็ม (กลับเป็นต้นใหม่ได้) */
export function regrow(state, day) {
  if (!state || state.d == null) return 'standing';
  const age = day - state.d;
  return age >= REGROW.grown ? 'grown' : age >= REGROW.sapling ? 'sapling' : 'stump';
}

/** ลบรายการที่โตเต็มแล้วออก (คืนโควตา) → ก้อนใหม่ ไม่แก้ของเดิม */
export function prune(cut, day) {
  return Object.fromEntries(Object.entries(cut ?? {}).filter(([, st]) => regrow(st, day) !== 'grown'));
}

/** ต้นไม้สำหรับ treeWork จากรายการในเซฟ · ไม่มีรายการ/โตเต็มแล้ว = ต้นใหม่ */
export function treeState(cut, index, dia, day, at = {}) {
  const st = cut?.[index];
  return st && regrow(st, day) !== 'grown' ? { dia, ...at, p: st.p, c: st.c ?? null, s: st.s ?? 0 } : fresh(dia, at);
}

/** บันทึกสถานะต้นลง wild.cut (เรียกหลัง doJob) · ตัดจบแล้วจดวัน d · ต้นที่ยังไม่ถูกแตะ (p=0 และไม่มีผ่า) ไม่จด */
export function record(wild, index, tree, day) {
  wild.cut ??= {};
  const ended = tree.p >= classOf(tree.dia).steps.length;
  if (!(tree.p > 0)) return wild.cut;
  const prev = wild.cut[index], d = ended ? (prev?.d ?? day) : undefined;
  wild.cut[index] = { p: tree.p, ...(tree.c && { c: tree.c }), ...(tree.s > 0 && { s: tree.s }), ...(d != null && { d }) };
  return wild.cut;
}

const counted = (dia) => WOOD_RULE.quotaClasses.includes(classOf(dia).id);

/** โควตาของโซน : { total ต้นที่ตัดได้ · cap เพดาน · used ที่ถูกตัด/กำลังตัดและยังไม่โตเต็ม } · forest = { trees:[{dia,zone}], cut, day } */
export function quotaOf(forest, zone) {
  const cut = forest.cut ?? {}, trees = forest.trees ?? [];
  const total = trees.filter((t) => t.zone === zone && counted(t.dia)).length;
  const used = Object.entries(cut).filter(([i, st]) => trees[i]?.zone === zone && counted(trees[i].dia) && regrow(st, forest.day) !== 'grown').length;
  return { total, cap: Math.floor(total * WOOD_RULE.quota), used };
}

/** ห้ามตัดใกล้ทาง ลำธาร ทางเข้า · forest.near = { trail(x,z), stream(x,z), gate(x,z) } คืนระยะเมตร (รับจากภายนอก) */
function tooClose(tree, near = {}) {
  return Object.keys(WOOD_RULE.noCut).find((k) => near[k] && near[k](tree.x, tree.z) < WOOD_RULE.noCut[k]) ?? null;
}

/** ตัดต้นนี้ได้ไหม → { ok, reason? } · reason = 'giant'|'axe'|'saw'|'wedge'|'stump'|'trail'|'stream'|'gate'|'quota'
 *  tree = { index, dia, zone, x, z } · ต้นที่เริ่มตัดแล้ว ตัดต่อได้เสมอ (ไม่ตรวจระยะ/โควตาซ้ำ) */
export function canCut(tree, forest, tools = {}) {
  const stop = blockedBy(tree, tools);
  if (stop) return { ok: false, reason: stop };
  const st = forest.cut?.[tree.index], stage = regrow(st, forest.day);
  if (stage === 'stump' || stage === 'sapling') return { ok: false, reason: 'stump' };
  if (st && stage === 'standing') return { ok: true };
  const close = tooClose(tree, forest.near);
  if (close) return { ok: false, reason: close };
  if (!counted(tree.dia)) return { ok: true };
  const q = quotaOf(forest, tree.zone);
  return q.used >= q.cap ? { ok: false, reason: 'quota' } : { ok: true };
}

/** จำนวนต้นขนาดเสาในผังป่า (ต้องไม่น้อยกว่า WOOD_RULE.minPoles) */
export const poleCount = (trees) => trees.filter((t) => classOf(t.dia).id === 'pole').length;

/** ย้ายเซฟ v2 → v3 : wood → firewood 1:1 ทั้งกระเป๋า ที่ฝาก ของตกพื้น · คง g.wild (door/searched/got/…) แล้วเติม cut
 *  คืนเซฟใหม่ (ไม่แก้ของเดิม) · เซฟ v3 คืนสำเนา · อย่างอื่น null */
export function migrateWood(save) {
  if (!save || (save.v !== 2 && save.v !== 3)) return null;
  const g = structuredClone(save);
  if (g.v === 3) return g;
  const swap = (bag) => { if (bag && 'wood' in bag) { if (bag.wood > 0) bag.firewood = (bag.firewood ?? 0) + bag.wood; delete bag.wood; } };
  swap(g.bag);
  for (const s of Array.isArray(g.store) ? g.store : [g.store]) swap(s);
  for (const d of g.drops ?? []) swap(d.bag);
  if (g.wild) g.wild.cut ??= {};
  g.v = 3;
  return g;
}
