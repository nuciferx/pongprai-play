// bedsView.js — ภาพแปลงปลูก 4 ผืนจาก farm_beds.glb (หน่วยเกม scale 1) : เปลี่ยนชิ้นตามสภาพแปลง · ผักวางที่จุดปลูกบนสันร่อง
import { Group, Mesh } from 'three';
import { Bucket, noise } from 'quad/mesh.js';
import { BED, CROP } from './config.js';
import { plotLook, slotsOf } from './beds.js';
import { SOIL } from './bag.js';
import { height } from './plot.js';

const LOOKS = Object.freeze(['wild', 'bare', 'tilled', 'wet']);
const SIZE = Object.freeze({ bean: 1.05, tuber: 1.9 });   // ขนาดผักต่อชนิด

/** จุดพื้นของแปลง : สูงสุดของมุมทั้งสี่กับกลาง ไม่ให้ดินโผล่ทะลุแปลง */
const floorOf = ({ x, z }) => Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => height(x + a * BED.w / 2, z + b * BED.d / 2)));

/** model = ฉากของ farm_beds.glb · → { update() } วาดใหม่ตาม g.bed */
export function createBeds(root, P, g, art, mat, model) {
  const pieces = Object.fromEntries(LOOKS.map((look) => [look, model.getObjectByName(`bed_${look}`)]));
  const plots = P.plots.map((c) => {
    const grp = new Group(), y = floorOf(c), shown = {};
    grp.position.set(c.x, y, c.z);
    for (const look of LOOKS) { const m = pieces[look].clone(); m.castShadow = m.receiveShadow = true; grp.add(m); shown[look] = m; }
    root.add(grp);
    return { c, y, shown };
  });
  const crops = new Mesh(new Bucket().geometry(), mat); crops.castShadow = crops.receiveShadow = true; root.add(crops);
  /** ผักทุกต้นรวมเป็นก้อนเดียว วางที่ plant_n ของแปลง */
  function plant() {
    const out = new Bucket();
    g.bed.forEach((b, i) => {
      if (b.s !== SOIL.planted) return;
      const { plot } = P.bed[i], { c, y } = plots[plot], [sx, sy, sz] = BED.site[slotsOf(P, plot).indexOf(i)];
      out.model(art.crops[`${CROP[b.crop].model}_${b.stage}`], { x: c.x + sx, y: y + sy, z: c.z + sz }, SIZE[b.crop] * (0.9 + 0.2 * noise(i, 3)), noise(i, 5) * 6);
    });
    crops.geometry.dispose(); crops.geometry = out.geometry(); crops.visible = out.pos.length > 0;
  }
  return {
    update() { plots.forEach((p, k) => { const look = plotLook(g, P, k); for (const l of LOOKS) p.shown[l].visible = l === look; }); plant(); },
  };
}
