// kitParts.js — ของกลางของชุดโมเดลปั้น (glb หนึ่งโหนด = หนึ่ง mesh) : โหลดครั้งเดียวและวางหลายที่ · ใช้โดย gateKit.js marketKit.js
import { InstancedMesh, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';

const cache = new Map();
async function read(file) {
  const out = new Map(), { scene } = await new GLTFLoader().loadAsync(new URL(file, import.meta.url).href);
  scene.traverse((o) => { if (o.isMesh) out.set(o.name, { geometry: o.geometry, material: o.material }); });
  return out;
}
/** ไฟล์ → Map(ชื่อโหนด → { geometry, material }) · ไฟล์ที่โหลดไม่ได้ถูกข้าม ผู้เรียกใช้ของเดิมแทนโหนดที่ขาด */
export async function loadKit(files) {
  const all = await Promise.all(files.map((file) => {
    if (!cache.has(file)) cache.set(file, read(file).catch((e) => { console.warn(`โหลดชุดโมเดล ${file} ไม่ได้ ใช้ของเดิม`, e.message); return new Map(); }));
    return cache.get(file);
  }));
  return new Map(all.flatMap((m) => [...m]));
}

const _pose = new Object3D();
/** วางโหนดเดียวกันหลายที่ : spots = [{ x, z, y?, yaw, size? }] */
export function scatter(v, { geometry }, material, spots, height) {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  spots.forEach((o, i) => {
    _pose.position.set(o.x, o.y ?? height(o.x, o.z), o.z); _pose.rotation.set(0, o.yaw ?? 0, 0); _pose.scale.setScalar(o.size ?? 1); _pose.updateMatrix(); mesh.setMatrixAt(i, _pose.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); v.scene.add(mesh);
}
function group(list, nodeOf) {
  const out = new Map();
  list.forEach((o, i) => { const node = nodeOf(o, i); if (node) out.set(node, [...(out.get(node) ?? []), o]); });
  return out;
}
/** → put(list, nodeOf, through) : วางของในรายการตามชื่อโหนด · through = โปร่งเมื่อบังตัวเรา (รัศมี see) */
export function placer(v, kit, see, height) {
  const clear = new Map(), tall = (m) => { if (!clear.has(m)) clear.set(m, v.seeThrough(see, m)); return clear.get(m); };
  return (list, nodeOf, through) => { for (const [node, spots] of group(list, nodeOf)) { const part = kit.get(node); if (part) scatter(v, part, through ? tall(part.material) : part.material, spots, height); } };
}
/** แถว [โหนด, x, z, y, หัน, ขนาด] ในค่าคงที่ → จุดวาง */
export const rowsOf = (rows) => rows.map(([node, x, z, y, yaw, size]) => ({ node, x, z, y, yaw, size }));
