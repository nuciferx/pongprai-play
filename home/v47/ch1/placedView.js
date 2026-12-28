// placedView.js — ภาพของที่วางแล้วบนแผนที่นี้ (ทุกชนิด) และเว้นหญ้ารอบของ · วาดใหม่เมื่อรายการเปลี่ยน · ไม่แก้สถานะเกม
import { PLACE_VIEW as VIEW } from './configPlace.js';
import { placedModel } from './placeModels.js';
import { placedAt } from './placeRules.js';

/** หญ้าของทุ่ง (S.field) : ไม่ส่งช่องที่ทับของที่วาง · → bump() เรียกเมื่อรายการเปลี่ยน */
function clearGrass(g, S) {
  const { field } = S;
  if (!field) return () => {};
  const each = field.each.bind(field);
  field.each = (p, r, visit) => { const list = placedAt(g, S.id); each(p, r, (c) => { if (!list.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < VIEW.clear)) visit(c); }); };
  return () => { field.revision += 1; };
}
export function createPlacedView({ v, g, S, foot }) {
  const shown = new Map(), bump = clearGrass(g, S);   // id → { root }
  let key = '';
  async function show(p) {
    const slot = { root: null }; shown.set(p.id, slot);
    const root = await placedModel(p.kind);
    if (!root || shown.get(p.id) !== slot) return;
    root.position.set(p.x, foot(p.x, p.z), p.z); root.rotation.y = p.yaw;
    slot.root = root; v.scene.add(root);
  }
  function sync(list) {
    for (const [id, { root }] of shown) if (!list.some((p) => p.id === id)) { if (root) v.scene.remove(root); shown.delete(id); }
    for (const p of list) if (!shown.has(p.id)) show(p);
    bump();
  }
  const update = () => { const list = placedAt(g, S.id), now = list.map((p) => p.id).join(); if (now !== key) { key = now; sync(list); } };
  update();
  return { update };
}
