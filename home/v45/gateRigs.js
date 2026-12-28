// gateRigs.js — จุดซ่อมหน้าประตู Ravenmouth ตามสัญญา rig ใน machines3d.js : ทางเกวียนไม้ รางเพาะชำ
// โมเดลพัง → โมเดลซ่อมแล้วเมื่อ on · ระหว่างนั้นอะไหล่ที่ใส่แล้วโผล่ทีละชิ้น (กล่องตามช่อง needs)
import { Group } from 'three';
import { Bucket, rgb, tint } from 'quad/mesh.js';
import { meshOf } from './machineParts.js';
import { gateKit } from './gateKit.js';
import { put } from './gateModels.js';

const plank = rgb('#b98f5e'), rope = rgb('#d8c08a'), metal = rgb('#8d949a');
/** [x, y, z, กว้าง x, สูง, ลึก z, สี] ตามลำดับช่อง needs · พิกัดในโมเดล (y = ฐานของชิ้น) */
const ROAD = [
  [0, 0.05, -2, 3.4, 0.05, 1.9, plank], [0, 0.05, 0, 3.4, 0.05, 1.9, plank], [0, 0.05, 2, 3.4, 0.05, 1.9, plank],
  [1.5, 0.1, 0, 0.1, 0.05, 6, rope],
];
const RAIL = [
  [-0.8, 0.28, 0, 1.3, 0.09, 0.09, metal], [0.8, 0.28, 0, 1.3, 0.09, 0.09, metal],
  [0, 0.14, 0.12, 2.4, 0.08, 0.14, plank], [1.45, 0.02, 0, 0.07, 0.42, 0.3, rope],
];

/** putModel(b, art, key, { x, z }, y) วางโมเดลชุดของแผนที่นั้น (ค่าตั้งต้น = bl_gate) · ใช้ซ้ำใน marketRigs.js · nodes = [พัง, ซ่อมแล้ว] ชื่อโหนดในชุดโมเดลปั้น (มาแทนเมื่อโหลดเสร็จ) · kitOf = ที่มาของชุดโมเดล */
export function rigOf(broken, fixed, pieces, putModel = put, nodes = null, kitOf = gateKit) {
  return ({ art, mat }) => {
    const root = new Group();
    const add = (bucket) => { const m = meshOf(bucket, mat); root.add(m); return m; };
    const model = (key) => { const b = new Bucket(); putModel(b, art, key, { x: 0, z: 0 }, 0); return add(b); };
    const piece = ([x, y, z, w, h, d, c]) => { const b = new Bucket(); b.box({ x, y, z }, w, h, d, c, 0, tint(c, 1.18)); return add(b); };
    const before = model(broken), after = model(fixed), parts = pieces.map(piece);
    if (nodes) kitOf().then((kit) => [before, after].forEach((m, i) => { const part = kit?.get(nodes[i]); if (part) { m.geometry = part.geometry; m.material = part.material; } }));
    return {
      root, exhaust: null, slots: pieces.map(([x, y, z]) => [x, y + 0.1, z]),
      sync(s) {
        before.visible = !s.on; after.visible = s.on;
        parts.forEach((m, i) => { m.visible = s.fit[i] && !s.on; });
      },
      update() {},
    };
  };
}
export const gateRoadRig = rigOf('gate_planks_broken', 'gate_planks_fixed', ROAD, put, ['mud_broken', 'mud_fixed']);
export const gateRailRig = rigOf('gate_rail_broken', 'gate_rail_fixed', RAIL, put, ['rail_broken', 'rail_fixed']);
