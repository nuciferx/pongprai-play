// fieldEdit.js — แก้ผังหญ้าของทุ่ง (S.field) ระหว่างบท : เว้นหญ้าใต้ซาก · ฟันหญ้าสูงให้เตี้ย และปล่อยให้ขึ้นใหม่ · ตรรกะล้วน
// ช่องหญ้า c ได้ธงเพิ่ม : gone = ไม่มีหญ้า · was = { cover, heightU } ก่อนถูกฟัน (forestGrassView.js วาดเป็นตอเตี้ย)
const all = (S, visit) => S.field.each({ x: 0, z: 0 }, Infinity, visit);

/** ไม่มีหญ้าในวง rings (เผื่อขอบ pad) */
export function clearGrass(S, rings, pad) {
  if (!S.field) return;
  for (const q of rings) S.field.each(q, q.r + pad, (c) => { if (Math.hypot(c.x - q.x, c.z - q.z) < q.r + pad) { c.gone = true; c.cover = false; } });
  const each = S.field.each.bind(S.field);
  S.field.each = (p, r, visit) => each(p, r, (c) => { if (!c.gone) visit(c); });
}
/** หญ้าสูงทุกช่อง → Map(id → ช่อง) */
export function tallCells(S) {
  const out = new Map();
  all(S, (c) => { if (c.cover) out.set(c.id, c); });
  return out;
}
export function cutCell(c, heightU) { c.was = { cover: c.cover, heightU: c.heightU }; c.cover = false; c.heightU = heightU; }
export function growCell(c) { if (c.was) Object.assign(c, c.was); c.was = null; }
/** บอกภาพว่าผังหญ้าเปลี่ยน */
export const touchField = (S) => { S.field.revision += 1; };
