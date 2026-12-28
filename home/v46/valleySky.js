// valleySky.js — ฉากหลังไกลสุดของแผนที่ใหญ่ : ท้องฟ้าไล่สีกับเมฆ และเนินต่อจากขอบพื้นออกไปจนหายในหมอก (เห็นวิวแล้วไม่เห็นขอบโลก)
import { BackSide, BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, ShaderMaterial, SphereGeometry } from 'three';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { VALLEY_SKY as S } from './configValley.js';
import { groundPattern } from './huntingGround.js';
import { GRID, landY } from './valleyLand.js';

function dome(v) {
  const mat = new ShaderMaterial({ side: BackSide, depthWrite: false, fog: false,
    uniforms: { uLow: { value: v.scene.fog.color }, uTop: { value: new Color(S.top) }, uCloud: { value: new Color(S.cloud) }, uTile: { value: groundPattern(v) }, uTime: v.time },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uLow; uniform vec3 uTop; uniform vec3 uCloud; uniform sampler2D uTile; uniform float uTime; varying vec3 vDir;
      void main() { vec3 d = normalize(vDir); float up = max(d.y, 0.0); vec3 c = mix(uLow, uTop, smoothstep(0.02, 0.5, up));
        vec2 at = d.xz / (up + 0.18) * 0.09 + uTime * 0.0006; float n = texture2D(uTile, at).b * 0.65 + texture2D(uTile, at * 2.7 + 0.3).b * 0.35;
        c = mix(c, uCloud, smoothstep(0.54, 0.72, n) * smoothstep(0.03, 0.2, up) * 0.75); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}` });
  const mesh = new Mesh(new SphereGeometry(S.radius, 24, 12), mat); mesh.frustumCulled = false; mesh.renderOrder = -10; v.scene.add(mesh);
  return mesh;
}
/** วงเนินรอบขอบพื้น : แถวแรกแนบขอบพอดี แล้วยกตัวเป็นเนินไกล */
function rim(v) {
  const x0 = GRID.x0, z0 = GRID.z0, x1 = x0 + (GRID.nx - 1) * GRID.step, z1 = z0 + (GRID.nz - 1) * GRID.step, pos = [], index = [], edge = [];
  const n = S.sides, run = (a, b, k) => a + (b - a) * k / n;
  for (let k = 0; k < n; k++) edge.push([run(x0, x1, k), z0, 0, -1]);
  for (let k = 0; k < n; k++) edge.push([x1, run(z0, z1, k), 1, 0]);
  for (let k = 0; k < n; k++) edge.push([run(x1, x0, k), z1, 0, 1]);
  for (let k = 0; k < n; k++) edge.push([x0, run(z1, z0, k), -1, 0]);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  edge.forEach(([x, z]) => S.rings.forEach(([out, lift]) => {
    const l = Math.hypot(x - cx, z - cz), px = x + (x - cx) / l * out, pz = z + (z - cz) / l * out, y = landY(x, z);
    pos.push(px, y * (1 - Math.min(1, out / 200) * 0.5) + lift * (0.35 + soft(px * 0.012, pz * 0.012, 71)) - (out ? 0 : 0.6), pz);
  }));
  const R = S.rings.length, E = edge.length;
  for (let i = 0; i < E; i++) for (let r = 1; r < R; r++) { const a = i * R + r, b = ((i + 1) % E) * R + r; index.push(a - 1, a, b, a - 1, b, b - 1); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(index); geo.computeVertexNormals();
  const mesh = new Mesh(geo, new MeshLambertMaterial({ color: S.hills, side: 2 })); mesh.frustumCulled = false; v.scene.add(mesh);
  return rimWoods(pos, index);
}
/** ป่าบนเนินไกล : สุ่มจุดบนผิวเนินจริง (เป็นภาพอย่างเดียว เดินไปไม่ถึง) */
function rimWoods(pos, index) {
  const rng = makeRng(S.seed), at = (i) => pos.slice(i * 3, i * 3 + 3), out = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])], area = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
    for (let n = area * S.woods + rng(); n >= 1; n--) {
      let u = rng(), w = rng(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
      const [x, y, z] = a.map((q, k) => q + (b[k] - q) * u + (c[k] - q) * w);
      if (soft(x * 0.03, z * 0.03, 47) < S.bare) continue;
      out.push({ x, y, z, id: rng() < 0.75 ? 'pine_m' : 'oak_m', h: S.tall[0] + (S.tall[1] - S.tall[0]) * rng(), yaw: rng() * 6.28, shade: 0.86 + rng() * 0.28, r: 0 });
    }
  }
  return out;
}
/** → { woods ป่าบนเนินไกล, update() ท้องฟ้าตามกล้อง } */
export function createValleySky(v) {
  const sky = dome(v), woods = rim(v);
  return { woods, update() { sky.position.copy(v.camera.position); } };
}
