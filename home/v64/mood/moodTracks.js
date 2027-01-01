// moodTracks.js — รอยเท้าคนและสัตว์ : แผ่นบางวนใช้ชุดเดียว ชัดบนหิมะ จางบนดิน ค่อย ๆ ถูกลมกลบ · รอยเก่าตามทางเข้าออกลานของสัตว์มีตั้งแต่เปิดแผนที่
import { InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three';
import { TRACKS as T } from './configMood.js';
import { COVER, COVER_GLSL } from './cover.js';
import { createStride, oldTrail } from './moodRules.js';

const SHAPES = `
  float oval(vec2 p, vec2 at, vec2 r) { return 1.0 - smoothstep(0.75, 1.05, length((p - at) / r)); }
  float printOf(vec2 p, float kind) {
    if (kind < 0.5) return max(oval(p, vec2(0.0, 0.34), vec2(0.72, 0.6)), oval(p, vec2(0.0, -0.62), vec2(0.56, 0.34)));
    if (kind < 1.5) return max(oval(p, vec2(-0.42, 0.0), vec2(0.34, 0.9)), oval(p, vec2(0.42, 0.0), vec2(0.34, 0.9)));
    if (kind < 2.5) return max(max(oval(p, vec2(0.0, -0.4), vec2(0.58, 0.46)), max(oval(p, vec2(-0.66, 0.28), vec2(0.24, 0.32)), oval(p, vec2(0.66, 0.28), vec2(0.24, 0.32)))), max(oval(p, vec2(-0.26, 0.68), vec2(0.23, 0.3)), oval(p, vec2(0.26, 0.68), vec2(0.23, 0.3))));
    return oval(p, vec2(0.0), vec2(0.95)) - oval(p, vec2(0.0, -0.35), vec2(0.42, 0.62));
  }`;
function material(time) {
  const mat = new MeshBasicMaterial({ color: '#2E2A28', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, COVER, { uNow: time });
    sh.vertexShader = 'attribute vec3 aPrint; varying vec3 vPrint; varying vec2 vPad; varying vec2 vOn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPrint = aPrint; vPad = position.xz * 2.0; vOn = (instanceMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = 'uniform float uNow; varying vec3 vPrint; varying vec2 vPad; varying vec2 vOn;\n' + COVER_GLSL + SHAPES + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float gone = clamp((uNow - vPrint.x) / vPrint.z, 0.0, 1.0);
      diffuseColor.a = printOf(vPad, vPrint.y) * (1.0 - gone * gone) * mix(0.2, 0.62, snowAt(vOn, 0.0));
      if (diffuseColor.a < 0.02) discard;`);
  };
  return mat;
}

/** ผืนรอยเท้า : stamp(จุด, ชนิด, เกิดเมื่อ, อายุ) */
function createPrints(v, S, age) {
  const geo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), attr = new InstancedBufferAttribute(new Float32Array(T.max * 3), 3), mesh = new InstancedMesh(geo, material(age), T.max), pose = new Object3D();
  geo.setAttribute('aPrint', attr); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 1; mesh.name = 'moodTracks'; v.scene.add(mesh);
  pose.rotation.order = 'YXZ';
  let next = 0;
  return (p, kind, born, life) => {
    if (S.isWet?.(p.x, p.z) || S.onBridge?.(p.x, p.z)) return;
    const i = next++ % T.max, e = 0.12, y = S.height(p.x, p.z), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rise = S.height(p.x + fx * e, p.z + fz * e) - y, roll = S.height(p.x + fz * e, p.z - fx * e) - y;
    pose.position.set(p.x, y + T.lift, p.z); pose.rotation.set(-Math.atan2(rise, e), p.yaw + Math.PI, Math.atan2(roll, e) * -1); pose.scale.set(kind.size[0], 1, kind.size[1]); pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix); attr.setXYZ(i, born, kind.shape, life);
    mesh.count = Math.min(T.max, next); mesh.instanceMatrix.needsUpdate = attr.needsUpdate = true;
  };
}
const CLEARING = { predator: 'wolf' };   // ชื่อลาน → ชนิดสัตว์ที่ทิ้งรอย

/** herd() = สัตว์ในแผนที่ตอนนี้ (ตัวที่บินอยู่ไม่ทิ้งรอย) · rider() = ชนิดรอยของตัวเรา (ขี่ม้า = กีบม้า) */
export function createTracks(v, S, { herd, rider }) {
  const age = { value: 0 }, stamp = createPrints(v, S, age), strides = new Map();   // age = เวลาของรอย เดินเร็วขึ้นเมื่อพายุกลบ
  let last = v.time.value;
  for (const c of S.clearings ?? []) {
    const kind = T.kinds[CLEARING[c.kind] ?? c.kind]; if (!kind) continue;
    for (const path of c.paths) oldTrail(kind, path.map((p) => ({ x: p.x ?? p[0], z: p.z ?? p[1] })), T.jump).forEach((p) => stamp(p, kind, -T.life * T.old, T.life));
  }
  function walk(id, kind, x, z) {
    if (!kind) return;
    const key = `${id}|${kind.shape}|${kind.step}`;
    if (!strides.has(key)) strides.set(key, createStride(kind, T.jump));
    for (const p of strides.get(key)(x, z)) stamp(p, kind, age.value, T.life);
  }
  return {
    /** bury = วินาทีที่รอยแก่เพิ่มจากพายุในเฟรมนี้ */
    update(at, bury = 0) {
      age.value += Math.min(0.5, v.time.value - last) + bury; last = v.time.value;
      walk('hero', T[rider()] ?? T.kinds[rider()], at.x, at.z);
      for (const h of herd()) if (!(h.lift > 0) && Number.isFinite(h.x)) walk(h.id, T.kinds[h.kind], h.x, h.z);
    },
  };
}
