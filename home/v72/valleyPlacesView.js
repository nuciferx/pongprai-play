// valleyPlacesView.js — ภาพสถานที่ร้าง จุดเด่น และอาคารริมน้ำของเมือง : ใกล้ใช้โมเดลเต็ม ไกลใช้รูปหยาบ · โปร่งเมื่อบังตัวเรา · ที่ตั้งอยู่ใน valleyPlaces.js
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { PLACE_FILES, PLACE_VIEW as V, TOWER_FOOT as FOOT } from './configPlaces.js';
import { TOWN_FILES } from './configTownKit.js';
import { UNIT } from './configValley.js';
import { loadKit } from './kitParts.js';
import { WILD } from './valleyLand.js';
import { SITES } from './valleyPlaces.js';
import { TOWN_SITES } from './valleyTownKit.js';
import { MINE_FILES } from './wild/configMine.js';

function stand(v, o, part, mat) {
  const m = new Mesh(part.geometry, mat); m.name = 'place';
  m.position.set(o.x, o.y, o.z); m.rotation.set(0, o.yaw, o.roll); m.castShadow = m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; v.scene.add(m);
  return m;
}
/** ฐานคอนกรีตของหอ ต่อจากสันเขื่อนลงถึงดิน */
function foot(v) {
  const o = SITES.find((s) => s.id === FOOT.id), [w, d, h] = FOOT.box.map((n) => n * UNIT);
  stand(v, { ...o, y: o.y - h / 2 + 0.03 }, { geometry: new BoxGeometry(w, h, d) }, new MeshStandardMaterial({ color: FOOT.ink, roughness: 0.96, flatShading: true }));
}
/** → { update(at) } */
export function createValleyPlaces(v) {
  const list = [], clear = new Map(), seen = (m) => { if (!clear.has(m)) clear.set(m, v.seeThrough(V.see, m)); return clear.get(m); };
  if (!WILD) foot(v);
  const ready = loadKit(WILD ? MINE_FILES : [...PLACE_FILES, ...TOWN_FILES]).then((kit) => {
    for (const o of [...SITES, ...TOWN_SITES]) {
      const near = kit.get(o.node), far = kit.get(`${o.node}_far`); if (!near) continue;
      list.push({ o, near: stand(v, o, near, seen(near.material)), far: far ? stand(v, o, far, far.material) : null, close: true });
    }
  });
  return { ready, update(at) {
    for (const p of list) {
      const d = Math.hypot(p.o.x - at.x, p.o.z - at.z), limit = p.far ? V.far : V.hide; p.close = d < limit + (p.close ? V.hold : 0);
      p.near.visible = p.close; if (p.far) p.far.visible = !p.close;
    }
  } };
}
