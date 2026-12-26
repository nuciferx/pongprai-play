// itemModels.js — โหลดโมเดลของเก็บครั้งเดียว : ชื่อโหนด → { geometry, material } · ไม่รู้จักกติกาและตำแหน่ง
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { ITEM_FILES } from './configItems.js';

let ready = null;
async function load() {
  const out = new Map(), loader = new GLTFLoader();
  const all = await Promise.all(ITEM_FILES.map((file) => loader.loadAsync(new URL(file, import.meta.url).href)));
  for (const { scene } of all) scene.traverse((o) => { if (o.isMesh) out.set(o.name, { geometry: o.geometry, material: o.material }); });
  return out;
}
/** → Promise<Map | null> · โหลดไม่ได้ = null (ผู้เรียกใช้ภาพสำรอง) */
export function itemModels() {
  ready ??= load().catch((e) => { console.warn('โหลดโมเดลของเก็บไม่ได้ ใช้ภาพสำรอง', e); return null; });
  return ready;
}
