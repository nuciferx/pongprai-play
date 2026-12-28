// gateKit.js — อาคาร รั้ว กำแพง และพืชรกของลานหน้าประตูจากชุดโมเดลปั้น (gatekit/*.glb) · โหลดไม่ได้ = โมเดลชุดเดิมจาก gateModels.js
import { Box3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { YARD_KIT as KIT, YARD_VINES } from './configYard.js';
import { createDoor } from './gateDoor.js';
import { buildings, props, wallSpots } from './gateModels.js';
import { BUILDINGS, PROPS, SAPLINGS, height } from './gatePlan.js';
import { loadKit, placer, rowsOf, scatter } from './kitParts.js';

/** ชื่อโหนด → { geometry, material } · โหลดครั้งเดียว · อาคารโหลดไม่ได้ = null */
export const gateKit = () => loadKit(KIT.files).then((kit) => (kit.has('pump') && kit.has('saw') ? kit : null));

function place(v, kit) {
  const put = placer(v, kit, KIT.see, height);
  put(BUILDINGS, (o) => KIT.node[o.key], true);
  put(PROPS.filter((o) => !o.rig), (o) => KIT.node[o.key], false);
  put(wallSpots(), (_, i) => KIT.walls[(i * 2) % KIT.walls.length], true);
  put(rowsOf(YARD_VINES), (o) => o.node, true);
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
      scatter(v, { geometry }, m.material, spots.map((s) => ({ ...s, y: height(s.x, s.z) + s.y, size })), height);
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
