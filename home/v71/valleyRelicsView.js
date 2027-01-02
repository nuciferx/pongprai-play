// valleyRelicsView.js — ภาพซากโลกเก่า : โมเดลจาก relics.glb และซากรถ · สายไฟรวมเส้นเดียวไหวตามลม · ถนนอยู่ใน valleyRoadView.js · ไม่แก้สถานะเกม
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { RELIC_FILES as FILES, RELIC_WIRE as W, SIGN_LIGHT } from './configRelics.js';
import { PLACE_VIEW } from './configPlaces.js';
import { UNIT } from './configValley.js';
import { WIND } from './configWater.js';
import { loadKit } from './kitParts.js';
import { height } from './valleyPlan.js';
import { POWER_WIRES } from './valleyPower.js';
import { SPOTS } from './valleyRelics.js';
import { createRocks } from './valleyRocksView.js';
import { createOldRoad } from './valleyRoadView.js';

/** ที่วางของชิ้นหนึ่ง : หันก่อนแล้วเอียงทั้งต้น */
function poseOf(o) {
  const at = new Object3D(), [deg, way] = o.lean, a = deg * Math.PI / 180;
  at.position.set(o.x, height(o.x, o.z), o.z);
  at.quaternion.setFromAxisAngle(new Vector3(Math.cos(way), 0, -Math.sin(way)), a).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), o.yaw));
  at.updateMatrix(); return at.matrix;
}
const brighter = (mat) => { const m = mat.clone(); m.color.setScalar(SIGN_LIGHT); return m; };
function place(v, kit) {
  const groups = new Map();
  for (const o of SPOTS) for (const node of o.node === 'car' ? FILES.carParts : [o.node]) groups.set(node, [...(groups.get(node) ?? []), poseOf(o)]);
  for (const [node, poses] of groups) {
    const part = kit.get(node); if (!part) continue;
    const mesh = new InstancedMesh(part.geometry, v.seeThrough(PLACE_VIEW.see, node.startsWith('sign_') && node !== 'sign_road' ? brighter(part.material) : part.material), poses.length);
    poses.forEach((m, i) => mesh.setMatrixAt(i, m)); mesh.name = 'relic'; mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); v.scene.add(mesh);
  }
}
/* ---------- สายไฟ ---------- */
const endOf = (id, i) => new Vector3(...W.ends[i]).multiplyScalar(UNIT).applyMatrix4(poseOf(SPOTS.find((o) => o.id === id)));
/** สายที่ยังขึง : หย่อนตามน้ำหนัก · จุด = [ตำแหน่ง, ไหวเท่าไร] */
function hung([a, b, i, sag]) {
  const p = endOf(a, i), q = endOf(b, i);
  return Array.from({ length: W.steps + 1 }, (_, k) => { const t = k / W.steps, bow = 4 * t * (1 - t), at = p.clone().lerp(q, t); at.y -= sag * UNIT * bow; return [at, bow]; });
}
/** สายขาด : ห้อยลงถึงพื้นแล้วทอดเลื้อยไปตามหญ้า */
function fallen([a, i, way, run]) {
  const p = endOf(a, i), dx = Math.sin(way), dz = Math.cos(way), out = [], n = W.steps, reach = 1.3 * UNIT;
  for (let k = 0; k <= n; k++) { const t = k / n, x = p.x + dx * reach * t * t, z = p.z + dz * reach * t * t, y = p.y + (height(x, z) + 0.02 - p.y) * t; out.push([new Vector3(x, y, z), 1.6 * t * (1 - t) ** 0.6]); }
  for (let k = 1; k <= n / 2; k++) { const t = k / (n / 2), d = reach + run * UNIT * t, bend = Math.sin(t * 7) * 0.22 * UNIT * t * 2, x = p.x + dx * d + dz * bend, z = p.z + dz * d - dx * bend; out.push([new Vector3(x, height(x, z) + 0.02, z), 0]); }
  return out;
}
function wires(v) {
  const pos = [], sway = [], idx = [], r = W.thick * UNIT;
  for (const line of [...[...W.span, ...POWER_WIRES.hung].map(hung), ...[...W.cut, ...POWER_WIRES.cut].map(fallen)]) line.forEach(([p, s], k) => {
    const from = pos.length / 3, along = line[Math.min(k + 1, line.length - 1)][0].clone().sub(line[Math.max(k - 1, 0)][0]).normalize(), u = new Vector3(along.y, -along.x, 0.001).normalize(), w = along.clone().cross(u);
    for (let j = 0; j < 3; j++) { const a = j * 2.094; pos.push(p.x + r * (u.x * Math.cos(a) + w.x * Math.sin(a)), p.y + r * (u.y * Math.cos(a) + w.y * Math.sin(a)), p.z + r * (u.z * Math.cos(a) + w.z * Math.sin(a))); sway.push(s); }
    if (k) for (let j = 0; j < 3; j++) { const m = (j + 1) % 3; idx.push(from + j, from + m, from - 3 + j, from + m, from - 3 + m, from - 3 + j); }
  });
  const geo = new BufferGeometry(), mat = new MeshLambertMaterial({ color: W.ink, side: 2 }); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('aSway', new Float32BufferAttribute(sway, 1)); geo.setIndex(idx); geo.computeVertexNormals();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = v.time;
    sh.vertexShader = 'uniform float uTime; attribute float aSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; float gust = 0.6 + 0.4 * sin(uTime * 0.7 + position.x * 0.2);
      transformed.xz += vec2(${WIND.dir.map((d) => d.toFixed(3)).join(', ')}) * aSway * ${W.sway.toFixed(3)} * gust * sin(uTime * 1.9 + position.x * 0.5);`);
  };
  const mesh = new Mesh(geo, mat); mesh.name = 'relicWires'; mesh.castShadow = true; v.scene.add(mesh);
}
/** → { update(at) } */
export function createValleyRelics(v) {
  wires(v); const road = createOldRoad(v);
  createRocks(v);
  loadKit([FILES.kit, FILES.signs, FILES.car]).then((kit) => place(v, kit));
  return road;
}
