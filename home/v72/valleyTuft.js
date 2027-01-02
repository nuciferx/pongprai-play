// valleyTuft.js — กอหญ้าของแผนที่ใหญ่ : ใบเรียวโค้งงอตามน้ำหนักตัวเอง สูงไม่เท่ากัน มีใบแห้งและก้านรวง · ใบทึบ ไม่มีรูปภาพ · สูง 0–1 กว้างราว 1
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshLambertMaterial } from 'three';
import { makeRng } from 'quad/grid.js';
import { VALLEY_TUFT as T } from './configValley.js';
import { COVER, COVER_GLSL } from './mood/cover.js';
import { WIND } from './configWater.js';

const INK = Object.fromEntries(Object.entries(T.ink).map(([k, c]) => [k, new Color(c)])), DRY = [INK.dryRoot, INK.dry, INK.straw], GREEN = [INK.root, INK.leaf, INK.tip];
/** ใบหนึ่ง : ค่อยเอนมากขึ้นทางปลาย (คานยื่นรับน้ำหนักตัวเอง) · bones ท่อน */
function blade(out, rng, i, { count, wide, bones }) {
  const a = i * 2.39996 + rng() * 0.6, foot = Math.sqrt((i + 0.5) / count) * T.foot, tall = T.tall[0] + (T.tall[1] - T.tall[0]) * rng() ** 0.8, lean = (0.12 + 0.55 * rng()) * (0.5 + foot / T.foot * 0.7), to = a + (rng() - 0.5) * 1.5, face = to + Math.PI / 2 + (rng() - 0.5) * 1.1;
  const dry = rng() < T.dry, inks = dry ? DRY : GREEN, w = wide * (0.7 + 0.6 * rng()), first = out.pos.length / 3, shade = 0.86 + rng() * 0.28, x0 = Math.cos(a) * foot, z0 = Math.sin(a) * foot;
  for (let s = 0; s <= bones; s++) {
    const t = s / bones, half = s === bones ? 0 : w / 2 * (1 - t ** 2.2 * 0.75), reach = lean * t ** 1.9 * tall, y = tall * t * (1 - lean * lean * t * t * 0.35);
    const c = (t < 0.5 ? inks[0].clone().lerp(inks[1], t * 2) : inks[1].clone().lerp(inks[2], t * 2 - 1)).multiplyScalar(shade);
    for (const k of s === bones ? [0] : [-1, 1]) { out.pos.push(x0 + Math.cos(to) * reach + Math.cos(face) * half * k, y, z0 + Math.sin(to) * reach + Math.sin(face) * half * k); out.col.push(c.r, c.g, c.b); }
  }
  for (let s = 0; s < bones; s++) { const p = first + s * 2; if (s === bones - 1) out.idx.push(p, p + 1, p + 2); else out.idx.push(p, p + 1, p + 3, p, p + 3, p + 2); }
}
/** ก้านรวง : ก้านบางกับรวงสีฟาง */
function stalk(out, rng) {
  const a = rng() * 6.28, r = rng() * T.foot * 0.7, x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(a) * 0.16, dz = Math.sin(a) * 0.16, f = rng() * 3.14, cx = Math.cos(f), cz = Math.sin(f);
  const row = (t, w, c) => { for (const k of [-1, 1]) { out.pos.push(x + dx * t * t + cx * w * k, t * T.ear, z + dz * t * t + cz * w * k); out.col.push(c.r, c.g, c.b); } }, p = out.pos.length / 3;
  row(0.3, 0.004, INK.leaf); row(0.8, 0.004, INK.dry); row(0.88, 0.013, INK.straw); row(1, 0.002, INK.straw);
  for (let s = 0; s < 3; s++) { const q = p + s * 2; out.idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
}
/** look = { count, wide, bones, ears } */
export function tuft(look, seed = 7) {
  const rng = makeRng(seed), out = { pos: [], col: [], idx: [] };
  for (let i = 0; i < look.count; i++) blade(out, rng, i, look);
  for (let i = 0; i < (look.ears ?? 0); i++) stalk(out, rng);
  const geo = new BufferGeometry(), up = new Float32Array(out.pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('position', new Float32BufferAttribute(out.pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(out.col, 3)); geo.setAttribute('normal', new Float32BufferAttribute(up, 3)); geo.setIndex(out.idx);
  return geo;
}
/**
 * วัสดุหญ้า : รับแสงและเงาแบบเดียวกับพื้น · โคนมืดเพราะใบบังกัน · ปลายสว่างเมื่อมองย้อนแดด · ลมกระโชกวิ่งเป็นคลื่นข้ามทุ่งทิศเดียวกับคลื่นน้ำ · หลบเท้าเรา
 * fade = [เริ่มขึ้น, ขึ้นเต็ม, เริ่มเตี้ย, หมด] ระยะจาก eye · root = ความสว่างโคน
 */
export function tuftMaterial(v, player, eye, fade, key, root = T.shade) {
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), [wx, wz] = WIND.dir, n = (x) => x.toFixed(3);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, COVER, { uTime: v.time, uPlayer: { value: player }, uEye: { value: eye }, uSunDir: { value: v.sun.position }, uSunTo: { value: v.sun.target.position } });
    sh.vertexShader = 'vec3 undo(mat4 m, vec3 w) { return vec3(dot(m[0].xyz, w) / dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, w) / dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, w) / dot(m[2].xyz, m[2].xyz)); }\nuniform float uTime; uniform vec2 uPlayer; uniform vec2 uEye; uniform vec3 uSunDir; uniform vec3 uSunTo; varying float vTip; varying float vBack;\n' + sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; vec2 base = instanceMatrix[3].xz; float away = distance(base, uEye);
      float up = smoothstep(${n(fade[0])}, ${n(fade[1])}, away) * smoothstep(${n(fade[3])}, ${n(fade[2])}, away); transformed.y *= up; transformed.xz *= smoothstep(0.0, 0.5, up);   // หดทั้งกอ ไม่เหลือแผ่นแบน
      vTip = position.y; float run = dot(base, vec2(${n(wx)}, ${n(wz)})), gust = 0.5 + 0.5 * sin(run * 0.5 - uTime * 1.7 + 1.6 * sin(dot(base, vec2(-0.23, 0.31)) + uTime * 0.21));
      vec2 step = base - uPlayer; float near = length(step), push = 1.0 - smoothstep(0.12, 0.6, near); vec2 lean = vec2(${n(wx)}, ${n(wz)}) * (0.05 + 0.17 * gust * gust + 0.035 * sin(uTime * 4.3 + base.x * 5.0 + base.y * 3.0 + position.x * 4.0));
      vec3 bend = undo(instanceMatrix, vec3(lean.x, 0.0, lean.y)); transformed.xz += bend.xz * position.y * position.y * length(instanceMatrix[1].xyz);
      transformed.xz += undo(instanceMatrix, vec3(step.x, 0.0, step.y) / max(near, 0.001)).xz * position.y * push * 0.3; transformed.y *= 1.0 - push * 0.35;
      vec3 look = normalize((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition); vBack = pow(max(dot(look, normalize(uSunDir - uSunTo)), 0.0), 2.0) + gust * 0.12;`);
    sh.fragmentShader = 'varying float vTip; varying float vBack;\n' + COVER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = strawOf(diffuseColor.rgb);
      diffuseColor.rgb *= ${n(root)} + ${n(1 - root)} * smoothstep(0.0, 0.55, vTip); diffuseColor.rgb *= 1.0 + vec3(0.9, 0.85, 0.3) * vBack * vTip;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');   // ใบสองหน้ารับแสงเท่ากัน
  };
  mat.customProgramCacheKey = () => 'valley-tuft-' + key;
  return mat;
}
