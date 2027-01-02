// cover.js — ชั้นทับบนวัสดุเดิม : ของเขียวกลายเป็นฟาง ดินหม่น หิมะเป็นหย่อมตามตำแหน่งโลก (พื้น หญ้า หิน ไม้ ใบ ใช้ลายหย่อมเดียวกัน)
// ค่าเริ่มต้นเป็น 0 ทั้งหมด = ภาพเดิมทุกแผนที่ · ผู้ตั้งค่าคือ mood.js
import { Color } from 'three';

export const COVER = {
  uStraw: { value: 0 }, uStrawLow: { value: new Color() }, uStrawHigh: { value: new Color() }, uSoil: { value: new Color() }, uSoilK: { value: 0 },
  uSnow: { value: new Color() }, uFall: { value: 0 }, uFrost: { value: 0 }, uRipple: { value: 0 },
};
/** แรงลมของหญ้า : uSway = คูณการส่าย · uLean = ลู่ไปทาง (x, z) */
export const WIND = { uSway: { value: 1 }, uLean: { value: { x: 0, y: 0 } } };

/** (สูตร snowAt มีคู่ใน moodRules.js ต้องแก้พร้อมกัน) snowAt(จุดบนพื้นโลก, ขยับเกณฑ์) → 0–1 : หย่อมยาวตามลม · straw(สี) = เขียวเป็นฟางตามความสว่างเดิม */
export const COVER_GLSL = `
uniform float uStraw; uniform vec3 uStrawLow; uniform vec3 uStrawHigh; uniform vec3 uSoil; uniform float uSoilK; uniform vec3 uSnow; uniform float uFall; uniform float uFrost; uniform float uRipple;
float coverHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float coverNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(coverHash(i), coverHash(i + vec2(1.0, 0.0)), f.x), mix(coverHash(i + vec2(0.0, 1.0)), coverHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float snowAt(vec2 p, float shift) {
  if (uFall <= 0.0) return 0.0;
  vec2 q = vec2(p.x * 0.88 + p.y * 0.48, p.y * 0.88 - p.x * 0.48);
  float n = coverNoise(q * vec2(0.16, 0.3)) * 0.58 + coverNoise(q * vec2(0.5, 0.95) + 7.3) * 0.27 + coverNoise(q * 3.1 + 2.7) * 0.15;
  return smoothstep(1.0 - uFall - 0.03, 1.0 - uFall + 0.06, n + shift);
}
vec3 strawOf(vec3 c) { float l = dot(c, vec3(0.3, 0.59, 0.11)); return mix(c, mix(uStrawLow, uStrawHigh, clamp(l * 1.7, 0.0, 1.0)), uStraw); }
`;

/** วัสดุหญ้าที่มี vGlowAt (ตำแหน่งโลก) แล้ว : ฟาง + น้ำค้างแข็งที่ปลายใบตรงหย่อมหิมะ */
export function grassCover(sh) {
  Object.assign(sh.uniforms, COVER);
  sh.fragmentShader = COVER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float tipOf = smoothstep(0.1, 0.42, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
    diffuseColor.rgb = strawOf(diffuseColor.rgb);
    if (uFrost > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uSnow, snowAt(vGlowAt.xz, 0.05) * tipOf * uFrost);`);
}

const CAP_VERTEX = `#include <project_vertex>
  vec4 capAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    capAt = instanceMatrix * capAt;
  #endif
  vCap = (modelMatrix * capAt).xyz;`;
/** ของแข็งและใบไม้ : หิมะเกาะเฉพาะหน้าที่หงายขึ้น · tone + k = ย้อมสีเดิม (ใบไม้) · more = เกาะง่ายกว่าพื้นเท่านี้ */
function capPatch(sh, { tone = null, k = 0, more = 0.14 }) {
  Object.assign(sh.uniforms, COVER, { uTone: { value: new Color(tone ?? '#FFFFFF') }, uToneK: { value: tone ? k : 0 } });
  sh.vertexShader = 'varying vec3 vCap;\n' + sh.vertexShader.replace('#include <project_vertex>', CAP_VERTEX);
  sh.fragmentShader = 'varying vec3 vCap; uniform vec3 uTone; uniform float uToneK;\n' + COVER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float capLight = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, uTone * capLight * 1.9, uToneK);
    vec3 capUp = normalize(cross(dFdx(vCap), dFdy(vCap)));
    diffuseColor.rgb = mix(diffuseColor.rgb, uSnow, smoothstep(0.5, 0.8, abs(capUp.y)) * snowAt(vCap.xz, ${more.toFixed(2)}) * 0.92);`);
}
/** วัสดุเดิม + หิมะเกาะ (ทำงานต่อท้าย onBeforeCompile เดิม) */
export function capped(mat, look = {}) {
  const prior = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prior.call(mat, sh, r); capPatch(sh, look); };
  mat.customProgramCacheKey = () => `${key}|cap${look.more ?? ''}`;
  return mat;
}
/** พื้น : แทรกหลังผสมหญ้ากับดินใน floorMaterial (ตัวแปร grass soil dirt a b มีแล้ว) */
export const FLOOR_COVER = `
      grass = strawOf(grass); soil = mix(soil, uSoil * (0.55 + 0.9 * a.g), uSoilK);`;
export const FLOOR_SNOW = `
      float drift = snowAt(vFloor, (b.b - 0.5) * 0.16 + (a.b - 0.5) * 0.1 - dirt * 0.07);
      float crest = dot(vFloor, vec2(0.88, 0.48)) * 17.0 + (b.b - 0.5) * 14.0 + (a.b - 0.5) * 4.0;
      float ripple = (abs(fract(crest / 6.2832) - 0.35) * 2.2 - 0.7) * uRipple * (1.0 - smoothstep(1.2, 3.0, fwidth(crest)));
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnow * (0.8 + 0.3 * a.b) * (1.0 + ripple) * (1.0 - 0.18 * rut * dirt), drift * 0.95);`;
