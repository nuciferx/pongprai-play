// forestStandView.js — ภาพต้นไม้ป่า TreeGen แบบ instanced : โมเดลเต็มใกล้ตัว โมเดลเบาไกลตัว · พุ่มที่บังกล้องโปร่งเป็นอุโมงค์
import { Box3, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { Bucket, noise, rgb, tint } from 'quad/mesh.js';
import { STAND } from './config.js';

const cache = new Map();
/** โหลด glb ครั้งเดียว → { parts: [{ geometry, material, matrix }], h, w } (วัดสูงกว้างจริงจากโมเดล) */
function model(loader, file) {
  if (!cache.has(file)) {
    cache.set(file, loader.loadAsync(new URL('./treegen/' + file + '.glb', import.meta.url).href).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      const parts = [], box = new Box3().setFromObject(scene), size = box.getSize(new Vector3());
      scene.traverse((m) => { if (m.isMesh) parts.push({ geometry: m.geometry, material: m.material, matrix: m.matrixWorld.clone() }); });
      if (!parts.length) throw new Error(file);
      return { parts, h: size.y, w: (size.x + size.z) / 2, y0: box.min.y };
    }));
  }
  return cache.get(file);
}

/** ชั้นภาพของชนิดหนึ่ง : InstancedMesh ต่อชิ้นของโมเดล · cap = จำนวนต้นสูงสุด */
function layer(src, cap, v, cast, species) {
  const meshes = src.parts.map((p) => {
    const own = v.seeThrough(STAND.see, p.material, STAND.seeLow), { geometry, material } = v.mood?.tree(species, p, own) ?? { geometry: p.geometry, material: own }, m = new InstancedMesh(geometry, material, cap);
    m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true;
    return m;
  });
  return { src, meshes, n: 0 };
}
const _pose = new Object3D(), _m = new Matrix4(), _tint = new Color();
/** ท่าวางของต้น t ตามโมเดล src (เขียนลง _pose) */
function stance(src, t, y) {
  const sy = t.h / src.h, sxz = t.w / src.w;
  _pose.position.set(t.x, y - STAND.sink - src.y0 * sy, t.z); _pose.rotation.set(0, t.yaw, 0); _pose.scale.set(sxz, sy, sxz); _pose.updateMatrix();
}
const _ray = new Raycaster(), _side = new MeshBasicMaterial({ side: DoubleSide });
/** ผิวลำต้นจริงของต้น t ที่ความสูง y (พิกัดโลก) มองออกไปทางมุม angle → ระยะจากแกนต้น | null */
function trunkRadius(src, t, ground, angle, y) {
  stance(src, t, ground); _ray.set(new Vector3(t.x, y, t.z), new Vector3(Math.cos(angle), 0, Math.sin(angle))); _ray.far = t.r * 3 + 0.2;
  const hits = src.parts.flatMap((p) => { const m = new Mesh(p.geometry, _side); m.matrixAutoUpdate = false; m.matrixWorld.multiplyMatrices(_pose.matrix, p.matrix); return _ray.intersectObject(m, false); });
  return hits.length ? Math.min(...hits.map((h) => h.distance)) : null;
}
/** วางต้นไม้ t ลงชั้น L : ย่อขยายให้ตรงสูง h กว้าง w ของต้น (โมเดลไกลปรับตามโมเดลเต็ม) */
function put(L, t, y) {
  const k = STAND.tint;
  stance(L.src, t, y);
  _tint.setScalar(k[0] + (k[1] - k[0]) * ((t.index * 0.6180339) % 1));
  L.meshes.forEach((m, i) => { m.setMatrixAt(L.n, _m.multiplyMatrices(_pose.matrix, L.src.parts[i].matrix)); m.setColorAt(L.n, _tint); });
  L.n++;
}
function flush(L) {
  L.meshes.forEach((m) => { m.count = L.n; m.visible = L.n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  L.n = 0;
}

/** ต้นไม้สำรองเมื่อโหลด glb ไม่ได้ : ลำต้นกับทรงกรวยรวมก้อนเดียว (ตำแหน่งและการชนเดิม) */
export function coneStand(trees, height) {
  const b = new Bucket(), bark = rgb('#5C4433'), leaf = { pine: rgb('#3F6845'), broad: rgb('#7E9A4A') };
  for (const t of trees) {
    const at = (k) => ({ x: t.x, y: height(t.x, t.z) + t.h * k, z: t.z }), d = Math.max(0.12, t.r), c = leaf[t.kind === 'pine' ? 'pine' : 'broad'];
    b.box(at(-0.02), d, t.h * 0.4, d, bark, t.yaw);
    for (let i = 0; i < 3; i++) b.cone(at(0.2 + i * 0.22), t.w * (0.5 - i * 0.12), t.h * 0.36, 7, tint(c, 0.86 + i * 0.12 + 0.1 * noise(t.index, i)), t.yaw + i);
  }
  return b;
}

/** สร้างป่า → Promise<{ group, update(at), stats() } | null> · null = โหลดไม่สำเร็จ (ใช้ป่า low-poly แทน) */
export async function createStand(trees, v, height) {
  const loader = new GLTFLoader(), by = new Map();
  for (const t of trees) { if (!by.has(t.species)) by.set(t.species, []); by.get(t.species).push(t); }
  const specs = [STAND.old && { id: 'banyan', file: STAND.old.file, far: STAND.old.file }, ...STAND.species].filter(Boolean).filter((s) => by.has(s.id));
  try {
    const sets = await Promise.all(specs.map(async (s) => {
      const [full, far] = await Promise.all([model(loader, s.file), model(loader, s.far)]), list = by.get(s.id);
      return { list, near: layer(full, list.length, v, true, s.id), far: layer(far, list.length, v, false, s.id) };
    }));
    const group = new Group(); group.name = 'TreeGenStand';
    sets.forEach((s) => group.add(...s.near.meshes, ...s.far.meshes));
    const last = new Vector3(1e9, 0, 1e9), near = v.quality.near, near2 = near * near;
    const update = (at) => {
      if (Math.hypot(at.x - last.x, at.z - last.z) < 1) return;
      last.set(at.x, 0, at.z);
      for (const s of sets) {
        for (const t of s.list) put((t.x - at.x) ** 2 + (t.z - at.z) ** 2 < near2 ? s.near : s.far, t, height(t.x, t.z));
        flush(s.near); flush(s.far);
      }
    };
    /** สถิติที่วาดอยู่ตอนนี้ : สามเหลี่ยมรวม และจำนวนชิ้นที่วาด (ยังไม่นับเงา) */
    const stats = () => sets.flatMap((s) => [s.near, s.far]).reduce((a, L) => {
      L.meshes.forEach((m, i) => { if (m.visible) { a.calls++; a.tris += m.count * (L.src.parts[i].geometry.index ?? L.src.parts[i].geometry.attributes.position).count / 3; } });
      return a;
    }, { tris: 0, calls: 0 });
    const trunk = (t, angle, y) => { const set = sets.find((s) => s.list.includes(t)); return set ? trunkRadius(set.near.src, t, height(t.x, t.z), angle, y) : null; };
    return { group, update, stats, trunk };
  } catch (error) {
    console.warn('โหลดต้นไม้ TreeGen ของป่าไม่สำเร็จ ใช้ป่าเดิมแทน', error);
    return null;
  }
}
