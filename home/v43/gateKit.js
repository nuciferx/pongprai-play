// gateKit.js — อาคาร รั้ว กำแพง และพืชรกของลานหน้าประตูจากชุดโมเดลปั้น (gatekit/*.glb) · โหลดไม่ได้ = โมเดลชุดเดิมจาก gateModels.js
import { Box3, InstancedMesh, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { YARD_KIT as KIT, YARD_VINES } from './configYard.js';
import { createDoor } from './gateDoor.js';
import { buildings, props, wallSpots } from './gateModels.js';
import { BUILDINGS, PROPS, SAPLINGS, height } from './gatePlan.js';

let ready = null;
async function load() {
  const out = new Map(), loader = new GLTFLoader();
  const all = await Promise.all(KIT.files.map((file) => loader.loadAsync(new URL(file, import.meta.url).href)));
  for (const { scene } of all) scene.traverse((o) => { if (o.isMesh) out.set(o.name, { geometry: o.geometry, material: o.material }); });
  return out;
}
/** ชื่อโหนด → { geometry, material } · โหลดครั้งเดียว · โหลดไม่ได้ = null */
export function gateKit() {
  ready ??= load().catch((e) => { console.warn('โหลดชุดโมเดลลานหน้าประตูไม่ได้ ใช้ชุดเดิม', e); return null; });
  return ready;
}

const _pose = new Object3D();
/** วางโหนดเดียวกันหลายที่ : spots = [{ x, z, y?, yaw, size? }] */
function scatter(v, { geometry }, material, spots) {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  spots.forEach((o, i) => {
    _pose.position.set(o.x, o.y ?? height(o.x, o.z), o.z); _pose.rotation.set(0, o.yaw ?? 0, 0); _pose.scale.setScalar(o.size ?? 1); _pose.updateMatrix(); mesh.setMatrixAt(i, _pose.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); v.scene.add(mesh);
}
/** รวมของชนิดเดียวกัน → Map(โหนด → จุดวาง) */
function group(list, nodeOf) {
  const out = new Map();
  list.forEach((o, i) => { const node = nodeOf(o, i); if (node) out.set(node, [...(out.get(node) ?? []), o]); });
  return out;
}
function place(v, kit) {
  const see = new Map(), tall = (m) => { if (!see.has(m)) see.set(m, v.seeThrough(KIT.see, m)); return see.get(m); };
  const put = (list, nodeOf, through) => { for (const [node, spots] of group(list, nodeOf)) { const part = kit.get(node); if (part) scatter(v, part, through ? tall(part.material) : part.material, spots); } };
  put(BUILDINGS, (o) => KIT.node[o.key], true);
  put(PROPS.filter((o) => !o.rig), (o) => KIT.node[o.key], false);
  put(wallSpots(), (_, i) => KIT.walls[(i * 2) % KIT.walls.length], true);
  put(YARD_VINES.map(([node, x, z, y, yaw, size]) => ({ node, x, z, y, yaw, size })), (o) => o.node, true);
}
/** ต้นกล้าในแปลงเพาะ : ส้มระยะต้นอ่อนจาก TreeGen */
async function seedlings(v) {
  const loader = new GLTFLoader(), { files, h } = KIT.seedlings;
  await Promise.all(files.map(async (file, k) => {
    const { scene } = await loader.loadAsync(new URL(`./treegen/${file}.glb`, import.meta.url).href), spots = SAPLINGS.filter((_, i) => i % files.length === k);
    scene.updateMatrixWorld(true);
    const size = h[k] / new Box3().setFromObject(scene).max.y;
    scene.traverse((m) => {
      if (!m.isMesh) return;
      const geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
      scatter(v, { geometry }, m.material, spots.map((s) => ({ ...s, y: height(s.x, s.z) + s.y, size })));
    });
  }));
}
function oldKit(v, art) { v.put('yard', props(art)); v.put('works', buildings(art), { mat: v.seeThrough(KIT.see) }); }
/** → { update(dt) } */
export function createGateKit(v, art, g) {
  const door = createDoor(v, art, g);
  gateKit().then((kit) => {
    if (!kit) { oldKit(v, art); return; }
    place(v, kit); door.dress(kit.get(KIT.door));
    seedlings(v).catch((e) => console.warn('โหลดต้นกล้าไม่ได้', e));
  });
  return { update: door.update };
}
