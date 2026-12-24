// walkIn.js — อาคารที่เดินเข้าไปได้ : โหลดโมเดลแยกชิ้น (.glb หน่วยเมตร ปั้นจาก tools/art/blender/home_*.py shed_*.py) แล้ววางในฉาก
// กติกาชิ้น : wall_<ด้าน> + roof* = จางได้ · wall_*_low floor = แสดงตลอด · col_* = กล่องชน (ซ่อน) · door* = บานประตู (ท่าปิด จุดหมุนที่บานพับ extras.swing)
//             prop_* = เฟอร์นิเจอร์ (กรอบชิ้น = กล่องชน · extras ส่งต่อ เช่น shelf_z)
// ข้อจำกัด : yaw ต้องเป็นจำนวนเท่าของ 90° เพราะกล่องชนของ hero.js เป็นกล่องตั้งฉาก
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';

const M = 0.46;                                       // หน่วยเกมต่อเมตร
const FADE = Object.freeze({ rate: 6, swing: Math.PI / 2 });
const cache = new Map();

/** โหลดไฟล์ .glb ครั้งเดียวต่อไฟล์ (file = ชื่อไฟล์ข้างโมดูลนี้) */
export function loadWalkIn(file) {
  if (!cache.has(file)) cache.set(file, new GLTFLoader().loadAsync(new URL(file, import.meta.url).href).then((g) => g.scene));
  return cache.get(file);
}

/** กล่องโลก { x, z, w, d, y0, top } จาก Box3 */
const flat = (b) => ({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, w: b.max.x - b.min.x, d: b.max.z - b.min.z, y0: b.min.y, top: b.max.y });
/** ทิศออกจากกลางอาคารตามแกนหลัก → [nx, nz] */
const facing = (b, c) => (Math.abs(b.x - c.x) > Math.abs(b.z - c.z) ? [Math.sign(b.x - c.x), 0] : [0, Math.sign(b.z - c.z)]);

/** mesh กล่องชนหนึ่งตัวอาจมีหลายกล่อง (เช่นผนังสองท่อนข้างประตู) : แยกตามจุดที่ต่อกันจริง → กล่องโลกทีละก้อน */
function solids(mesh) {
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index, v = new Vector3(), key = [], up = new Map();
  const find = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  for (let i = 0; i < pos.count; i++) { const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`; key.push(k); if (!up.has(k)) up.set(k, k); }
  const tri = idx ? (i) => idx.getX(i) : (i) => i, n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) { const a = find(key[tri(i)]); for (const j of [1, 2]) up.set(find(key[tri(i + j)]), a); }
  const parts = new Map();
  for (let i = 0; i < pos.count; i++) {
    const r = find(key[i]); if (!parts.has(r)) parts.set(r, new Box3());
    parts.get(r).expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  }
  return [...parts.values()].map(flat);
}

/** แยกชิ้นตามกติกา และเตรียมวัสดุของชิ้นที่จางได้ */
function sort(root) {
  const out = { fades: [], cols: [], doors: [], props: [] };
  root.traverse((o) => {
    if (!o.isMesh && !o.name.startsWith('door')) return;
    if (o.name.startsWith('col_')) { o.visible = false; out.cols.push(o); return; }
    if (o.name.startsWith('door')) { if (o.parent?.name?.startsWith('door')) return; out.doors.push(o); }
    else if (o.name.startsWith('prop_')) out.props.push(o);
    else if (/^wall_[^_]+$/.test(o.name) || o.name.startsWith('roof')) { o.material = o.material.clone(); o.material.transparent = true; out.fades.push({ o, a: 1 }); }
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  });
  return out;
}

/** วางอาคารที่ at (จุดพื้นกลาง) หมุน yaw · คืน walls/props (กล่องชน · กล่องบานประตูมี on()) mark (ชิ้นสำคัญ) inside() update() open(bool) */
export function placeWalkIn(scene, model, at, yaw) {
  const root = model.clone(true);
  root.scale.setScalar(M); root.rotation.y = yaw; root.position.set(at.x, at.y, at.z);
  const part = sort(root), box = (o) => flat(new Box3().setFromObject(o, true));
  scene.add(root); root.updateMatrixWorld(true);
  const walls = part.cols.flatMap(solids), mark = { door: [] };
  const room = walls.reduce((b, w) => b.union(new Box3(new Vector3(w.x - w.w / 2, 0, w.z - w.d / 2), new Vector3(w.x + w.w / 2, 0, w.z + w.d / 2))), new Box3());
  const mid = { x: (room.min.x + room.max.x) / 2, z: (room.min.z + room.max.z) / 2 };
  let shut = false;
  for (const d of part.doors) { const b = box(d), [nx, nz] = facing(b, mid); mark.door.push({ ...b, nx, nz }); walls.push({ ...b, on: () => shut }); }
  /** เปิดหรือปิดบานประตู (ปิดอยู่ = ช่องประตูชน) */
  const open = (on) => { shut = !on; for (const d of part.doors) d.rotation.y = on ? d.userData.swing ?? FADE.swing : 0; };
  open(true);
  const props = part.props.map((o) => ({ name: o.name.slice(5), data: o.userData, ...box(o) }));
  for (const p of props) mark[p.name] = p;
  for (const f of part.fades) [f.nx, f.nz] = f.o.name.startsWith('roof') ? [0, 0] : facing(box(f.o), mid);
  const inside = (p) => p.x > room.min.x + 0.05 && p.x < room.max.x - 0.05 && p.z > room.min.z + 0.05 && p.z < room.max.z - 0.05;

  /** ตัวเราในอาคาร → หลังคาและผนังที่หันหากล้องหายไป (ขอบผนังเตี้ยแสดงตลอด) */
  let first = true;
  function update(dt, hero, cam) {
    const inRoom = inside(hero), cx = cam.x - mid.x, cz = cam.z - mid.z, k = first ? 1 : Math.min(1, dt * FADE.rate); first = false;
    for (const f of part.fades) {
      const want = inRoom && (f.nx === 0 && f.nz === 0 || f.nx * cx + f.nz * cz > 0) ? 0 : 1;
      f.a += (want - f.a) * k; f.o.material.opacity = f.a; f.o.material.depthWrite = f.a > 0.9; f.o.castShadow = f.a > 0.5; f.o.visible = f.a > 0.03;
    }
    return inRoom;
  }
  return { root, walls, props, mark, inside, update, open };
}
