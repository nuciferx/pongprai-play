// gateFinds.js — ภาพของที่เก็บได้ในลานหน้าประตู : โมเดลปั้นชุดเดียวกับทุ่ง (itemLayer.js) · โหลดไม่ได้ = ก้อนเดิมจาก gateModels.js
import { clearGrass } from './ch1/fieldEdit.js';
import { ITEM_LOOK } from './configItems.js';
import { YARD_FIND } from './configYard.js';
import { pickups } from './gateModels.js';
import { createItemLayer } from './itemLayer.js';

const lookOf = (f) => YARD_FIND.item[f.item] ?? YARD_FIND.model[f.look] ?? null;
/** ก้อนยางที่ให้กรีด (โหมดเดิม) วาดด้วยโค้ดเดิมเสมอ จึงแยกจากของที่มีโมเดล */
export function createGateFinds(v, S, g, art) {
  const got = () => g.sites[S.id].got, list = S.finds.map((f, i) => ({ look: lookOf(f), x: f.x, z: f.z, yaw: f.yaw || undefined, i })).filter((f) => f.look);
  let layer = null, plain = false;
  clearGrass(S, list.map((f) => ({ x: f.x, z: f.z, r: ITEM_LOOK[f.look].clear })), 0);
  const show = () => {
    layer?.show((i) => got()[i]);
    v.put('finds', pickups(art, S, got().map((n, i) => n && (plain || !lookOf(S.finds[i] ?? {})))));
  };
  createItemLayer(v, S.height, list).then((l) => { layer = l; plain = !l; show(); });
  return { show, update: (dt, t, at, work) => layer?.update(dt, t, at, work) };
}
