// siteFinds.js — ภาพของที่เก็บได้ในแผนที่เมือง : โมเดลปั้นชุดเดียวกับทุ่ง (itemLayer.js) · โหลดไม่ได้ = ก้อนเดิมจาก pickups
import { clearGrass } from './ch1/fieldEdit.js';
import { ITEM_LOOK } from './configItems.js';
import { createItemLayer } from './itemLayer.js';

/** find = { item: {รหัสของ: หน้าตา}, model: {โมเดลเดิม: หน้าตา} } (ดูชนิดของก่อน) · pickups(art, S, got) = ภาพเดิม · จุดที่ไม่มีหน้าตาวาดด้วยภาพเดิมเสมอ */
export function createSiteFinds(v, S, g, art, find, pickups) {
  const lookOf = (f) => find.item[f?.item] ?? find.model[f?.look] ?? null;
  const got = () => g.sites[S.id].got, list = S.finds.map((f, i) => ({ look: lookOf(f), x: f.x, z: f.z, yaw: f.yaw || undefined, i })).filter((f) => f.look);
  let layer = null, plain = false;
  clearGrass(S, list.map((f) => ({ x: f.x, z: f.z, r: ITEM_LOOK[f.look].clear })), 0);
  const show = () => {
    layer?.show((i) => got()[i]);
    v.put('finds', pickups(art, S, got().map((n, i) => n && (plain || !lookOf(S.finds[i])))));
  };
  createItemLayer(v, S.height, list).then((l) => { layer = l; plain = !l; show(); });
  return { show, update: (dt, t, at, work) => layer?.update(dt, t, at, work) };
}
