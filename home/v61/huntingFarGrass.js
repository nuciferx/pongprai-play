// huntingFarGrass.js — แถบพงทึบนอกขอบทุ่งรอยเท้า บอกว่าสุดแผนที่ · อยู่นิ่งทั้งแถบ (หญ้าในแผนที่อยู่ที่ forestGrassView.js)
import { Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';
import { makeRng } from 'quad/grid.js';
import { HUNT, HUNT_FAR as F } from './configHunting.js';
import { clump } from './forestGrassGeo.js';
import { glowPatch } from './nightGlow.js';
import { WIND } from './mood/cover.js';

const PARTS = F.parts;

function material(v) {
  const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WIND); sh.uniforms.uTime = v.time;
    sh.vertexShader = 'uniform float uTime; uniform float uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      transformed.x += uSway * position.y * 0.07 * sin(dot(instanceMatrix[3].xz, vec2(1.7, 0.7)) + uTime * 1.9);`);
    glowPatch(sh);
  };
  return mat;
}
/** จุดรอบขอบทั้งสี่ด้าน เว้นลำธารและทางเข้า */
function spots(S, rng) {
  const out = [];
  for (let i = 0; i < F.rim; i++) {
    const side = i % 4, run = (rng() * 2 - 1) * (HUNT.half + F.band), off = HUNT.half + 0.1 + rng() ** 1.2 * F.band, s = side < 2 ? -1 : 1;
    const p = side % 2 ? { x: run, z: s * off } : { x: s * off, z: run };
    if (S.streamOf(p) < HUNT.stream.bank || (p.x < 0 && Math.abs(p.z) < 2)) continue;
    out.push({ ...p, tall: F.tall[0] + rng() * F.tall[1], shade: 0.6 + rng() * 0.32 });
  }
  return out;
}
/** แบ่งตามทิศรอบแผนที่ PARTS ส่วน กล้องหันไปทางไหนวาดแค่ส่วนนั้น */
export function createFarGrass(v, S) {
  const rng = makeRng(S.seed + 77), list = spots(S, rng), pose = new Object3D(), color = new Color(), geo = clump({ blades: F.blades, seed: 11 }), mat = material(v);
  const parts = Array.from({ length: PARTS }, () => []);
  for (const p of list) parts[Math.floor((Math.atan2(p.z, p.x) / Math.PI + 1) / 2 * PARTS) % PARTS].push(p);
  for (const part of parts) {
    const mesh = new InstancedMesh(geo, mat, part.length);
    part.forEach((p, i) => {
      pose.position.set(p.x, -0.03, p.z); pose.rotation.y = rng() * Math.PI * 2; pose.scale.set(1.15, p.tall, 1.15);
      pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, color.setScalar(p.shade));
    });
    mesh.computeBoundingSphere(); mesh.name = 'farGrass'; v.scene.add(mesh);
  }
}
