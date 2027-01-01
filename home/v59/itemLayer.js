// itemLayer.js — ภาพของเก็บบนพื้น (เห็ด ผักป่า หญ้าแห้ง เหล็ก ไม้) : ชิ้นอ่อนไหวตามลม · กำลังเก็บ = โยกตามมือ · เก็บแล้วลอยเข้าเป้ · ไม่แก้สถานะเกม
import { InstancedMesh, Object3D, Quaternion, Vector2, Vector3 } from 'three';
import { ITEM_LOOK, ITEM_SCALE, ITEM_TAKE as TAKE, ITEM_WIND as WIND } from './configItems.js';
import { itemModels } from './itemModels.js';

const _axis = new Vector3(), _q = new Quaternion(), _to = new Vector3(), UP = new Vector3(0, 1, 0), OFF = 1e-4;
const smooth = (k) => k * k * (3 - 2 * k);

/** วัสดุที่ไหวตามลมและเอนหนีตัวเรา (ยิ่งสูงยิ่งไหว) */
function softMaterial(mat, time, player, soft) {
  const { r, k } = WIND.brush;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uPlayer = { value: player };
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPlayer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 base = instanceMatrix[3].xz, delta = base - uPlayer; float near = length(delta), high = position.y * position.y;
      vec3 away = inverse(mat3(instanceMatrix)) * vec3(near > 0.001 ? delta / near : vec2(0.0), 0.0).xzy;
      transformed.xz += away.xz * high * (1.0 - smoothstep(0.2, ${r.toFixed(2)}, near)) * ${k.toFixed(2)};
      float phase = dot(base, vec2(1.7, 0.7)) + position.x * 2.0;
      transformed.x += high * ${soft.toFixed(3)} * (sin(phase + uTime * ${WIND.hz.toFixed(2)}) + 0.4 * sin(phase * 2.3 + uTime * 3.1));
      transformed.z += high * ${(soft * 0.6).toFixed(3)} * sin(phase * 1.3 + uTime * ${(WIND.hz * 0.8).toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => `item-soft-${soft}`;
  return mat;
}
/** ของชนิด kind ที่ตัวเรากำลังเก็บอยู่ → { i, k ความคืบหน้า 0–1 } | null */
export const workOn = (hero, kind) => (hero.busy?.offer.kind === kind ? { i: hero.busy.offer.i, k: Math.min(1, hero.busy.t / hero.busy.need) } : null);
/** spots = [{ look, x, z, yaw?, i }] (ลำดับคงที่) → ช่องภาพของแต่ละจุด */
const slotsOf = (spots, height) => spots.map((p, k) => {
  const { nodes, size } = ITEM_LOOK[p.look];
  return { ...p, y: height(p.x, p.z), yaw: p.yaw ?? (k * 2.4) % 6.283, node: nodes[k % nodes.length], size: ITEM_SCALE * size * (0.92 + 0.16 * ((k * 0.618) % 1)), on: false, go: null, held: 0 };
});
function meshes(v, models, slots, player) {
  const by = new Map(), out = [];
  for (const s of slots) by.set(s.node, [...(by.get(s.node) ?? []), s]);
  for (const [node, list] of by) {
    const { geometry, material } = models.get(node), { soft, tint } = ITEM_LOOK[list[0].look], mat = material.clone();
    mat.color.setScalar(tint);
    if (soft) { softMaterial(mat, v.time, player, soft); v.mood?.herb(mat); }
    const mesh = new InstancedMesh(geometry, mat, list.length);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; v.scene.add(mesh); out.push(mesh);
    list.forEach((s, at) => { s.mesh = mesh; s.at = at; });
  }
  return out;
}

/**
 * → Promise<layer | null> (โหลดโมเดลไม่ได้ = null)
 * layer.show(has) : has(i) = ยังมีของที่จุด i ไหม · ของที่เพิ่งหายไปใกล้ตัวเราจะลอยเข้าเป้
 * layer.update(dt, t, at, work) : at = ตัวเรา · work = { i, k } จุดที่กำลังเก็บกับความคืบหน้า 0–1 หรือ null
 */
export async function createItemLayer(v, height, spots) {
  const models = await itemModels();
  if (!models) return null;
  const player = new Vector2(1e6, 1e6), slots = slotsOf(spots, height), all = meshes(v, models, slots, player), pose = new Object3D(), hero = { x: 1e6, z: 1e6 };
  let started = false;

  function put(s, scale, tilt = 0, a = 0, hop = 0) {
    pose.position.set(s.x, s.y, s.z);
    if (hop) { pose.position.lerp(_to.set(hero.x, height(hero.x, hero.z) + TAKE.bag, hero.z), smooth(hop)); pose.position.y += Math.sin(Math.PI * hop) * TAKE.up; }
    pose.quaternion.setFromAxisAngle(_axis.set(Math.sin(a), 0, -Math.cos(a)), tilt).multiply(_q.setFromAxisAngle(UP, s.yaw));
    pose.scale.setScalar(scale); pose.updateMatrix(); s.mesh.setMatrixAt(s.at, pose.matrix); s.mesh.instanceMatrix.needsUpdate = true;
  }
  const rest = (s) => put(s, s.on ? s.size : OFF);
  /** กำลังเก็บ : โยกไปมาแล้วเอนเข้าหาตัวเรามากขึ้นเรื่อย ๆ */
  function tug(s, k, t) {
    const { pull } = ITEM_LOOK[s.look], toMe = Math.atan2(hero.z - s.z, hero.x - s.x), on = Math.min(1, k * 3);
    s.held = 1; put(s, s.size, pull * on * (0.35 + 0.4 * k + 0.3 * Math.sin(t * TAKE.hz)), toMe);
  }
  function fly(s, dt) {
    s.go += dt; const k = Math.min(1, s.go / TAKE.sec);
    if (k >= 1) { s.go = null; rest(s); return; }
    put(s, s.size * (1 - (1 - TAKE.small) * smooth(k)), 0.5 * k, s.yaw, Math.max(OFF, k));
  }
  function show(has) {
    for (const s of slots) {
      const on = !!has(s.i), was = s.on;
      if (started && on === was) continue;
      s.on = on;
      if (was && !on && Math.hypot(hero.x - s.x, hero.z - s.z) < TAKE.near) { s.go = 0; v.burst(s, ITEM_LOOK[s.look].crumbs, TAKE.crumbs, TAKE.crumb); } else { s.go = null; rest(s); }
    }
    started = true;
  }
  function update(dt, t, at, work) {
    hero.x = at.x; hero.z = at.z; player.set(at.x, at.z);
    for (const s of slots) {
      if (s.go !== null) fly(s, dt);
      else if (s.on && work?.i === s.i) tug(s, work.k, t);
      else if (s.held) { s.held = 0; rest(s); }
    }
  }
  return { show, update, meshes: all };
}
