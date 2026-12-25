// garden.js — ของที่เปลี่ยนตามการเล่น : กอหญ้ารก ดอกไม้ หิน ท่อนไม้ ต้นส้ม ร่องดินและผัก
import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, DoubleSide, Quaternion, Vector3 } from 'three';
import { cropGeometry } from './cropView.js';
import { inQuad, noise } from 'quad/mesh.js';
import { height } from './plot.js';
import { createBeds } from './bedsView.js';
import * as scenery from './scenery.js';

const TUFTS = 5, BLOOM = 0.52;
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), UP = new Vector3(0, 1, 0);
const ground = (p) => ({ ...p, y: height(p.x, p.z) });
const quadOf = (P, c) => P.grid.cells[c].map((v) => ({ ...P.grid.verts[v], y: 0 }));

/** วัสดุใบหญ้าโยกตามลม (ยิ่งสูงยิ่งโยก) */
function windy(time) {
  const m = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5; transformed.x += sin(uTime * 1.8 + ph) * 0.12 * position.y; transformed.z += cos(uTime * 1.3 + ph) * 0.08 * position.y;');
  };
  return m;
}

/** กลุ่มต้นเล็กที่ย่อขยายได้ทีละต้น */
function patch(scene, geo, mat, spots) {
  const mesh = new InstancedMesh(geo, mat, Math.max(1, spots.length)), size = spots.map((s) => s.on), goal = spots.map((s) => s.on), busy = new Set();
  const set = (i) => { const s = spots[i]; mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromAxisAngle(UP, s.turn), _s.setScalar(Math.max(0.0001, s.size * size[i])))); };
  spots.forEach((_, i) => set(i)); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return {
    aim(i, v, now = false) { goal[i] = v; if (now) size[i] = v; busy.add(i); },
    update(dt) { if (!busy.size) return; for (const i of busy) { const d = goal[i] - size[i]; size[i] += Math.sign(d) * Math.min(Math.abs(d), dt * (d < 0 ? 7 : 2.2)); set(i); if (size[i] === goal[i]) busy.delete(i); } mesh.instanceMatrix.needsUpdate = true; },
  };
}

function weedField(scene, P, g, time) {
  const cells = P.weeds.map((w, i) => ({ cell: w.cell, on: g.weeds[i] }));
  const half = [[], []], own = cells.map(() => []), flowers = [], bloom = new Map();
  cells.forEach(({ cell, on }, k) => {
    const q = quadOf(P, cell);
    for (let i = 0; i < TUFTS; i++) {
      const p = ground(inQuad(q, 0.14 + 0.72 * noise(cell, i), 0.14 + 0.72 * noise(cell, i + 9))), side = i % 2;
      own[k].push([side, half[side].push({ ...p, turn: noise(cell, i + 20) * 6.28, size: 0.8 + 0.65 * noise(cell, i + 30), on }) - 1]);
    }
    if (noise(cell, 40) > BLOOM) bloom.set(k, flowers.push({ ...ground(inQuad(q, 0.3 + 0.4 * noise(cell, 41), 0.3 + 0.4 * noise(cell, 42))), turn: noise(cell, 43) * 6, size: 0.8 + 0.5 * noise(cell, 44), on: on ? 0 : 1, look: Math.floor(noise(cell, 45) * 2) }) - 1);
  });
  const mat = windy(time), tufts = half.map((s, i) => patch(scene, scenery.tuft(i + 1).geometry(), mat, s)), pots = patch(scene, scenery.flower(1).geometry(), mat, flowers);
  const cut = (k) => { for (const [side, i] of own[k]) tufts[side].aim(i, 0); if (bloom.has(k)) pots.aim(bloom.get(k), 1); };
  /** แล็บ : ซ่อนกอหญ้าทีละกอที่ hide(จุด) เป็นจริง (ใต้แปลงที่จอง) · กอที่เหลือกลับมาเต็ม */
  const clear = (hide) => { half.forEach((spots, side) => spots.forEach((p, i) => tufts[side].aim(i, hide(p) ? 0 : 1, true))); tufts.forEach((t) => t.update(0)); };
  return { cut(e) { cut(e.weed); }, clear, update(dt) { tufts.forEach((t) => t.update(dt)); pots.update(dt); } };
}

function solidAt(parent, bucket, mat, p, yaw = 0) {
  const m = new Mesh(bucket.geometry(), mat);
  m.position.set(p.x, height(p.x, p.z), p.z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; parent.add(m);
  return m;
}
/** model = ฉากของ farm_beds.glb · → { cut(e), soil(), rock(i), log(i, left), fruit(), shake(kind, i), update(dt) } */
export function createGarden(scene, P, g, art, mat, time, bedModel) {
  const root = new Group(), weeds = weedField(scene, P, g, time), wobble = new Map();
  scene.add(root);
  const rocks = P.rocks.map((p, i) => solidAt(root, scenery.rock(i + 1), mat, p, i)), logs = P.logs.map((p, i) => solidAt(root, scenery.log(i + 1), mat, p, p.yaw));
  const full = cropGeometry(art.crops, 'orange', 6), bare = cropGeometry(art.crops, 'orange', 5);
  const trees = P.trees.map((p, i) => { const m = new Mesh(full, mat); m.position.set(p.x, height(p.x, p.z), p.z); m.rotation.y = i * 1.7; m.castShadow = m.receiveShadow = true; root.add(m); return m; });
  const beds = createBeds(root, P, g, art, mat, bedModel);
  const api = {
    cut: weeds.cut,
    clearWeeds: weeds.clear,
    soil: beds.update,
    sync() { rocks.forEach((m, i) => { m.visible = !!g.rocks[i]; }); logs.forEach((m, i) => { m.visible = !!g.logs[i]; m.scale.z = m.scale.x = g.logs[i] === 1 ? 0.8 : 1; }); trees.forEach((m, i) => { m.geometry = g.fruit[i] ? full : bare; }); },
    shake(kind, i) { const m = { rock: rocks, log: logs, fruit: trees }[kind]?.[i]; if (m) wobble.set(m, 0.35); },
    update(dt) { weeds.update(dt); for (const [m, t] of wobble) { const left = t - dt; m.rotation.z = left > 0 ? Math.sin(left * 45) * left * 0.35 : 0; if (left > 0) wobble.set(m, left); else wobble.delete(m); } },
  };
  api.soil(); api.sync();
  return api;
}
