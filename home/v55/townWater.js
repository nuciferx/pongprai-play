// townWater.js — ผิวน้ำของแม่น้ำข้างเมือง : แถบตามแนว points สีน้ำไล่ลึกตื้น มีริ้วไหลช้า ๆ (ฉากหลัง เดินลงไม่ได้)
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { groundPattern } from './huntingGround.js';

/** แถบกว้าง half สองข้างของแนว (จุดที่มี y / half ของตัวเองใช้ค่านั้น : แม่น้ำไล่ระดับใน valleyWater.js) · uv = [ขวาง −1..1, ระยะตามน้ำ] */
function ribbon(points, half, y, { over = 0.8, drop = 0 } = {}) {
  const pos = [], uv = [], index = [];
  let run = 0;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    if (i) run += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    const w = p.half ? p.half + over : half, h = p.y === undefined ? y : p.y - drop;
    for (const s of [-1, 1]) { pos.push(p.x + nx * w * s, h, p.z + nz * w * s); uv.push(s, run); }
    if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** o = { y, color, foam } · river = { points, width } พิกัดแผนที่ */
export function createTownWater(v, river, o) {
  const mat = new MeshStandardMaterial({ color: o.color, roughness: 0.35, side: 2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTile: { value: groundPattern(v) }, uFoam: { value: new Color(o.foam) }, uTime: v.time });
    sh.vertexShader = 'varying vec2 vWay;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = uv;');
    sh.fragmentShader = 'uniform sampler2D uTile; uniform vec3 uFoam; uniform float uTime; varying vec2 vWay;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float a = texture2D(uTile, vec2(vWay.x * 0.9, vWay.y * 0.07 - uTime * 0.03)).b, b = texture2D(uTile, vec2(vWay.x * 0.6 + 0.3, vWay.y * 0.045 - uTime * 0.018)).b;
      float line = smoothstep(0.06, 0.0, abs(a - b));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.72 + 0.35 * abs(vWay.x)), uFoam, line * 0.4);`);
  };
  const mesh = new Mesh(ribbon(river.points, river.width / 2 + 0.8, o.y, o), mat);
  mesh.receiveShadow = true; v.scene.add(mesh);
  return mesh;
}
