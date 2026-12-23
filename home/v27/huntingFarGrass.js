// huntingFarGrass.js — หญ้าไกลของทุ่งรอยเท้า : กอย่อไม่กี่ใบทั้งแผนที่ในการวาดครั้งเดียว เห็นหย่อมพงสูงจากไกลเพื่อวางแผนย่อง · จางหายเมื่อหญ้าจริงขึ้นแทน
import { Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { HUNT, HUNT_FAR as F } from './configHunting.js';
import { clump } from './forestGrassGeo.js';

/** ย่อกอเป็นศูนย์ในรัศมีหญ้าจริง แล้วโตขึ้นที่ขอบ */
function material(v, player) {
  const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), near = v.quality.grass;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = v.time; sh.uniforms.uPlayer = { value: player };
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPlayer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec2 base = instanceMatrix[3].xz;
      vec3 transformed = position * smoothstep(${(near * 0.84).toFixed(2)}, ${near.toFixed(2)}, distance(base, uPlayer));
      transformed.x += position.y * 0.07 * sin(dot(base, vec2(1.7, 0.7)) + uTime * 1.9);`);
  };
  return mat;
}
/** ช่องในทุ่ง : พงสูงทุกช่อง หญ้าเตี้ยเว้นห่าง · แถบนอกขอบทึบ บอกว่าสุดแผนที่ */
function spots(S, rng) {
  const out = [];
  S.field.each({ x: 0, z: 0 }, HUNT.half, (c) => { if (c.cover || rng() < F.low) out.push({ x: c.x, y: c.y, z: c.z, tall: c.heightU, wide: c.cover ? 1.15 : 0.8, shade: c.cover ? 0.68 : 0.98 }); });
  for (let i = 0; i < F.rim; i++) {
    const side = i % 4, run = (rng() * 2 - 1) * (HUNT.half + F.band), off = HUNT.half - 0.8 + rng() ** 1.4 * F.band, s = side < 2 ? -1 : 1;
    const p = side % 2 ? { x: run, z: s * off } : { x: s * off, z: run };
    if (S.streamOf(p) < HUNT.stream.bank || (p.x < 0 && Math.abs(p.z) < 2)) continue;
    out.push({ ...p, y: 0, tall: 0.45 + rng() * 0.4, wide: 1.5, shade: 0.6 + rng() * 0.12 });
  }
  return out;
}
export function createFarGrass(v, S) {
  const rng = makeRng(S.seed + 77), list = spots(S, rng), player = new Vector2(1e3, 1e3), pose = new Object3D(), color = new Color();
  const mesh = new InstancedMesh(clump({ blades: F.blades, segments: 1, seed: 11 }), material(v, player), list.length);
  list.forEach((p, i) => {
    pose.position.set(p.x + (rng() - 0.5) * 0.3, p.y - 0.03, p.z + (rng() - 0.5) * 0.3); pose.rotation.y = rng() * Math.PI * 2; pose.scale.set(p.wide, p.tall, p.wide);
    pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, color.setScalar(p.shade + rng() * 0.2));
  });
  mesh.frustumCulled = false; mesh.name = 'farGrass'; v.scene.add(mesh);
  return { update(at) { player.set(at.x, at.z); } };
}
