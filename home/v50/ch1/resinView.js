// resinView.js — ภาพยางไม้ : รอยยางสีอำพันไหลเกาะผิวลำต้นจริงของทุกต้น · ขูดแล้วเหลือรอยขูดสีเนื้อไม้กับยางติดขอบ จนกว่าจะไหลใหม่ · วาดเฉพาะต้นใกล้ตัว
import { DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { Bucket, rgb } from 'quad/mesh.js';
import { ITEM_SCALE, RESIN_NODES } from '../configItems.js';
import { itemModels } from '../itemModels.js';
import { RESIN_VIEW as VIEW } from './configTorch.js';
import { resinAt, resinTrees } from './resinRules.js';

/** รอยขูด : แผ่นรีแนวตั้งนูนตามลำต้น กลางเป็นเนื้อไม้ ขอบเข้ม (หน้าออก +z) */
function scarGeo() {
  const { w, h, wood, edge } = VIEW.scar, b = new Bucket(), mid = { x: 0, y: 0, z: 0.012 }, n = 10, fresh = rgb(wood), rim = rgb(edge);
  const ring = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 - 0.16 * (i % 2); return { x: Math.cos(a) * w * k, y: Math.sin(a) * h * k, z: -0.004 }; });
  ring.forEach((p, i) => b.tri(mid, p, ring[(i + 1) % n], fresh, rim, rim));
  return b.geometry();
}
/** ต้นไม้ TreeGen ที่ตำแหน่งนี้ · ต้นกล่องของลานหน้าประตู = undefined */
const grownAt = (S, t) => S.trees?.find((q) => q.x === t.x && q.z === t.z && q.species);

export async function createResinView({ v, g, S, look, hero }) {
  const models = await itemModels();
  if (!models) return null;
  const trees = resinTrees(S).map((t) => ({ ...t, real: grownAt(S, t), skins: [] })), cap = trees.length * VIEW.drops.length, pose = new Object3D();
  const layer = (geometry, material) => { const m = new InstancedMesh(geometry, material, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; v.scene.add(m); return m; };
  const resin = RESIN_NODES.map((id) => layer(models.get(id).geometry, models.get(id).material)), scars = layer(scarGeo(), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: DoubleSide }));
  const at = { x: 1e6, z: 1e6 };
  let shown = null, waiting = false;

  /** จุดเกาะที่ k ของต้น t → { angle, r } วัดผิวเปลือกจากโมเดลจริงครั้งเดียว · ต้นกล่อง = กลางหน้ากล่อง · ป่ายังโหลดไม่เสร็จ = null */
  function skin(t, i, k, y) {
    if (t.skins[k]) return t.skins[k];
    if (!t.real) return (t.skins[k] = { angle: -t.x + k * Math.PI / 2, r: VIEW.box });
    const angle = VIEW.drops[k][0] + i * 0.9, r = look.trunk?.(t.real, angle, y);
    if (r === undefined) return null;
    return (t.skins[k] = { angle, r: r ?? t.r * 0.8 });
  }
  function add(mesh, t, spot, y, scale) {
    const r = spot.r - VIEW.sink;
    pose.position.set(t.x + Math.cos(spot.angle) * r, y, t.z + Math.sin(spot.angle) * r); pose.rotation.set(0, Math.PI / 2 - spot.angle, 0); pose.scale.setScalar(scale); pose.updateMatrix(); mesh.setMatrixAt(mesh.count++, pose.matrix);
  }
  function drawTree(t, i, full) {
    VIEW.drops.forEach(([, up, size], k) => {
      const y = S.height(t.x, t.z) + up, spot = skin(t, i, k, y), mesh = resin[(i + k) % resin.length];
      if (!spot) { waiting = true; return; }
      if (full) add(mesh, t, spot, y, ITEM_SCALE * size);
      else { add(scars, t, { ...spot, r: spot.r + VIEW.sink }, y, 0.8 + 0.3 * size / 1.5); add(mesh, t, { ...spot, r: spot.r + VIEW.sink }, y - VIEW.scar.h * VIEW.ooze, ITEM_SCALE * size * VIEW.left); }
    });
  }
  function draw(left) {
    waiting = false;
    for (const m of [...resin, scars]) m.count = 0;
    trees.forEach((t, i) => { if (Math.hypot(t.x - at.x, t.z - at.z) < VIEW.near) drawTree(t, i, left.has(i)); });
    for (const m of [...resin, scars]) m.instanceMatrix.needsUpdate = true;
  }
  return {
    update() {
      const left = new Set(resinAt(g, S).map((t) => t.i)), key = [...left].join(), moved = Math.hypot(hero.at.x - at.x, hero.at.z - at.z) > VIEW.step;
      if (key === shown && !moved && !waiting) return;
      shown = key; if (moved) { at.x = hero.at.x; at.z = hero.at.z; }
      draw(left);
    },
  };
}
