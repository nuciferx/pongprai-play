// valleyGrass.js — หญ้ากอเตี้ยแบบทุ่งรอยเท้าบนแผนที่ใหญ่ : ปลูกเป็นแปลงรอบจุดหน้าตัวเรา แปลงที่ไกลคืนที่ให้แปลงใหม่ · ดูเฉย ๆ ไม่ซ่อนตัว
import { Color, InstancedMesh, Object3D, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { GRASS_LOOK } from './config.js';
import { VALLEY_GRASS as G } from './configValley.js';
import { clump } from './forestGrassGeo.js';
import { breeze } from './forestGrassView.js';
import { landY, tilt } from './valleyLand.js';
import { built, laneAt, onDam, waterAt, waterY } from './valleyPlan.js';

const SIDE = Math.round(G.plot / G.cell), LOTS = SIDE * SIDE, _pose = new Object3D(), _tint = new Color();

/** กอที่ไกลค่อย ๆ เตี้ยลงจนหมด ไม่เห็นขอบวงหญ้า */
function material(v, player, eye) {
  const mat = breeze(v.time, player, true, GRASS_LOOK.sway, GRASS_LOOK.bend, GRASS_LOOK.near), base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    base(sh);
    sh.uniforms.uEye = { value: eye };
    sh.vertexShader = 'uniform vec2 uEye;\n' + sh.vertexShader.replace('vec3 transformed = position;', `vec3 transformed = position;\n      transformed.y *= smoothstep(${G.reach.toFixed(1)}, ${(G.reach - G.fade).toFixed(1)}, distance(instanceMatrix[3].xz, uEye));`);
  };
  mat.customProgramCacheKey = () => 'valley-grass';
  return mat;
}
/** กอในช่องหนึ่ง · null = ไม่ขึ้น (ทาง น้ำ อาคาร หน้าผา) */
function tuft(x, z, rng) {
  const way = laneAt(x, z), w = waterAt(x, z), [gx, gz] = tilt(x, z);
  if ((way && way.edge < G.keep) || (w && w.edge < G.bank) || Math.hypot(gx, gz) > G.steep || built(x, z) || onDam(x, z) || waterY(x, z) > landY(x, z)) return null;
  const cover = (!way || way.edge > 1.5) && soft(x * 0.35, z * 0.35, G.seed) > G.patch, [lo, hi] = cover ? G.high : G.low;
  return { tall: lo + (hi - lo) * rng(), wide: cover ? 1.05 : 0.68, shade: (cover ? 0.62 : 0.94) + rng() * 0.23 };
}
function plant(mesh, a, b, peak) {
  const rng = makeRng(G.seed + a * 7919 + b * 104729), x0 = a * G.plot, z0 = b * G.plot;
  let n = 0;
  for (let k = 0; k < LOTS; k++) {
    const x = x0 + (k % SIDE + rng()) * G.cell, z = z0 + (Math.floor(k / SIDE) + rng()) * G.cell, turn = rng() * Math.PI * 2, t = tuft(x, z, rng);
    if (!t) continue;
    _pose.position.set(x, landY(x, z) - GRASS_LOOK.sink, z); _pose.rotation.y = turn; _pose.scale.set(t.wide, (t.tall + GRASS_LOOK.sink) / peak, t.wide); _pose.updateMatrix();
    mesh.setMatrixAt(n, _pose.matrix); mesh.setColorAt(n++, _tint.setScalar(t.shade));
  }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  if (n) mesh.computeBoundingSphere();
}

/** → { update(at) } */
export function createValleyGrass(v) {
  const player = new Vector2(), spot = new Vector2(), mat = material(v, player, spot), near = clump({ blades: v.quality.blades }), thin = clump({ blades: Math.min(G.blades, v.quality.blades) }), plots = new Map(), spare = [];
  near.computeBoundingBox(); const peak = near.boundingBox.max.y;
  const gap = (a, b, p) => Math.hypot((a + 0.5) * G.plot - p.x, (b + 0.5) * G.plot - p.z), wide = G.reach + G.plot * 0.71;
  function open(a, b) {
    const mesh = spare.pop() ?? new InstancedMesh(near, mat, LOTS);
    plant(mesh, a, b, peak); mesh.name = 'valleyGrass'; v.scene.add(mesh); plots.set(`${a},${b}`, { a, b, mesh });
  }
  function drop(eye) { for (const [id, o] of plots) if (gap(o.a, o.b, eye) > wide + 2) { v.scene.remove(o.mesh); spare.push(o.mesh); plots.delete(id); } }
  function missing(eye) {
    const out = [], span = Math.ceil(wide / G.plot), ca = Math.floor(eye.x / G.plot), cb = Math.floor(eye.z / G.plot);
    for (let a = ca - span; a <= ca + span; a++) for (let b = cb - span; b <= cb + span; b++) { const d = gap(a, b, eye); if (d <= wide && !plots.has(`${a},${b}`)) out.push({ a, b, d }); }
    return out.sort((m, n) => m.d - n.d);
  }
  let ready = false;
  return { update(p) {
    const eye = { x: p.x - Math.sin(v.cam.yaw) * G.lead, z: p.z - Math.cos(v.cam.yaw) * G.lead }; player.set(p.x, p.z); spot.set(eye.x, eye.z); drop(eye);
    const todo = missing(eye), n = ready ? G.perFrame : todo.length; ready = true;
    for (const o of todo.slice(0, n)) open(o.a, o.b);
    for (const o of plots.values()) { o.mesh.geometry = gap(o.a, o.b, eye) > G.near + G.plot / 2 ? thin : near; o.mesh.visible = o.mesh.count > 0; }
  } };
}
