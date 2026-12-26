// placeModels.js — โมเดลของชนิดที่วางได้ : โหลดไฟล์ละครั้ง แล้วทำสำเนาตัวจริงหรือเงา · ไม่รู้จักกติกา
import { Box3, CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { PLACE_KINDS, PLACE_VIEW as VIEW } from './configPlace.js';

const files = new Map();
function sceneOf(file) {
  if (!files.has(file)) files.set(file, new GLTFLoader().loadAsync(new URL(file, import.meta.url).href).then((g) => g.scene, (e) => { console.warn(VIEW.warn, e?.message ?? e); return null; }));
  return files.get(file);
}
/** ตัวจริงของชนิด kind : กลางฐานอยู่ที่จุดกำเนิด · โหลดไม่ได้ = null */
export async function placedModel(kind) {
  const { file, node, scale } = PLACE_KINDS[kind].model, scene = await sceneOf(file), own = scene?.getObjectByName(node)?.clone(true);
  if (!own) return null;
  const group = new Group(), box = new Box3().setFromObject(own), mid = box.getCenter(new Vector3());
  own.position.sub(new Vector3(mid.x, box.min.y, mid.z)); group.add(own); group.scale.setScalar(scale);
  group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return group;
}
/** เงาของชนิด kind : โมเดลโปร่งสีเดียว + วงบนพื้น → { root, tint(ok) } */
export async function ghostModel(kind) {
  const mat = new MeshLambertMaterial({ color: VIEW.good, emissive: VIEW.good, emissiveIntensity: VIEW.glow, vertexColors: true, flatShading: true, transparent: true, opacity: VIEW.alpha }), flat = new MeshBasicMaterial({ color: VIEW.good, transparent: true, opacity: VIEW.disc, depthWrite: false, depthTest: false });
  const root = new Group(), body = await placedModel(kind), disc = new Mesh(new CircleGeometry(PLACE_KINDS[kind].r * 1.35, 28), flat);
  disc.rotation.x = -Math.PI / 2; disc.renderOrder = 8; root.add(disc);
  if (body) { body.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; } }); root.add(body); }
  return { root, tint(ok) { mat.color.set(ok ? VIEW.good : VIEW.bad); mat.emissive.copy(mat.color); flat.color.copy(mat.color); } };
}
