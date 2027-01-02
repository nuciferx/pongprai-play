// waterShade.js — ผิวน้ำสองแบบ : น้ำนิ่ง (อ่าง) สะท้อนภาพรอบอ่างตามกฎ Fresnel มองทะลุตามกฎ Beer–Lambert · น้ำไหล ลายเดินตามเวลาเดินทางจริงของน้ำ
// ทึบทั้งหมด (คำนวณสีพื้นใต้น้ำเอง) จึงไม่ต้องวาดซ้อน
import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three';
import { UNIT } from './configValley.js';
import { SKY_NIGHT as SN, WATER_NIGHT as WN } from './configValleyNight.js';
import { WATER_LOOK as L, WAVES, WIND } from './configWater.js';
import { groundPattern } from './huntingGround.js';
import { waveSet } from './waterHydro.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lumOf = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const lightLum = (v) => Math.max(0.002, lumOf(v.sun.color) * v.sun.intensity + lumOf(v.sky.color) * v.sky.intensity);

/** ค่าแสงที่ใช้ร่วมกันทุกผิวน้ำและละออง · tick() อ่านแสงจริงของฉาก (เรียกซ้ำก่อนวาดเพื่อให้รับค่าหลัง nightView) */
export function waterLight(v) {
  const ink = { ...L, ...v.mood?.look.lake }, dayTop = new Color(ink.sky), duskTop = new Color(SN.dusk.top), nightTop = new Color(SN.night.top);
  const dayHill = new Color(ink.hill), duskHill = new Color(WN.dusk.hill), nightHill = new Color(WN.night.hill);
  const white = new Color(1, 1, 1), duskEnv = new Color(WN.dusk.envTint), nightEnv = new Color(WN.night.envTint);
  const u = {
    uTime: v.time, uTile: { value: groundPattern(v) }, uSun: { value: new Color() }, uSky: { value: new Color() }, uSunDir: { value: new Vector3() },
    uTop: { value: dayTop.clone() }, uLow: { value: v.scene.fog.color }, uHill: { value: dayHill.clone() }, uFoam: { value: new Color(L.foam) },
    uGlint: { value: 1 }, uMist: { value: 1 }, uEnvScale: { value: 1 }, uEnvTint: { value: white.clone() },
  };
  let shotLum = 0;
  const tick = () => {
    const d = Math.max(0, Math.min(1, v.dark ?? 0)), tD = smooth(0, SN.split[0], d), tN = smooth(SN.split[1], 1, d);
    u.uSun.value.copy(v.sun.color).multiplyScalar(v.sun.intensity / Math.PI);
    u.uSky.value.copy(v.sky.color).multiplyScalar(v.sky.intensity / Math.PI);
    u.uSunDir.value.copy(v.sun.position).sub(v.sun.target.position).normalize();
    u.uTop.value.copy(dayTop).lerp(duskTop, tD).lerp(nightTop, tN);
    u.uHill.value.copy(dayHill).lerp(duskHill, tD).lerp(nightHill, tN);
    u.uGlint.value = 1 + (WN.glint - 1) * tN;
    u.uMist.value = 1 + (WN.mist - 1) * tN;
    u.uEnvTint.value.copy(white).lerp(duskEnv, tD * (1 - tN)).lerp(nightEnv, tN);
    u.uEnvScale.value = shotLum > 0 ? Math.max(WN.envMin, Math.min(WN.envMax, lightLum(v) / shotLum)) : 1;
  };
  return { ink, u, tick, lum: () => lightLum(v), mark(lum) { shotLum = lum; } };
}
const COMMON = `uniform float uTime; uniform sampler2D uTile; uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uSunDir; uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uHill; uniform vec3 uFoam; uniform float uGlint; uniform float uEnvScale; uniform vec3 uEnvTint;
#include <common>
#include <fog_pars_fragment>
float fresnel(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }   // น้ำ n = 1.33
float glint(vec3 n, vec3 see, float sharp) { return pow(max(dot(n, normalize(uSunDir + see)), 0.0), sharp) * (sharp + 8.0) / 25.0; }
vec3 lit(float up) { return uSun * max(up, 0.0) + uSky; }`;
const FINISH = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>';

function make(light, own, vertexShader, fragmentShader, more = {}) {
  const uniforms = Object.assign(UniformsUtils.clone(UniformsLib.fog), light.u, own);
  const mat = new ShaderMaterial({ uniforms, vertexShader, fragmentShader: COMMON + fragmentShader, fog: true, ...more });
  mat.onBeforeRender = light.tick;
  return mat;
}

/** อ่าง : bed = { map ความลึก (ม.), box [x0, z0, กว้าง, ยาว] } · boil = จุดที่น้ำเขื่อนตก (หรือ null) · env เติมทีหลัง */
export function lakeMaterial(light, bed, boil) {
  const waves = waveSet(WIND, WAVES).map(([kx, kz, w, a]) => new Vector4(kx / UNIT, kz / UNIT, w, a * UNIT)), [ax, az, bw, bd] = bed.box;
  const own = {
    uBed: { value: bed.map }, uBox: { value: new Vector4(...bed.box) }, uWave: { value: waves }, uWind: { value: new Vector2(...WIND.dir) }, uEnv: { value: null }, uHas: { value: 0 }, uCore: { value: new Vector3(ax + bw / 2, 0, az + bd / 2) }, uSpan: { value: new Vector2(bw / 2 * L.basin[0], bd / 2 * L.basin[1]) },
    uDeep: { value: new Color(light.ink.deep) }, uBedInk: { value: new Color(light.ink.bed) }, uAbsorb: { value: new Vector3(...L.absorb) }, uBoil: { value: boil ? new Vector4(boil.x, boil.z, boil.r, 1) : new Vector4(0, 0, 1, 0) },
  };
  return make(light, own, `varying vec3 vAt;
#include <common>
#include <fog_pars_vertex>
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, `
uniform sampler2D uBed; uniform vec4 uBox; uniform vec4 uWave[${waves.length}]; uniform vec2 uWind; uniform samplerCube uEnv; uniform float uHas; uniform vec3 uCore; uniform vec2 uSpan;
uniform vec3 uDeep; uniform vec3 uBedInk; uniform vec3 uAbsorb; uniform vec4 uBoil; varying vec3 vAt;
/** ภาพรอบอ่าง : ลากรังสีไปชนผนังหุบเขา (วงรี) แล้วค่อยเปิดภาพ เงาสะท้อนจึงอยู่ตรงที่ของมัน */
vec3 mirror(vec3 r) {
  float up = clamp(r.y, 0.0, 1.0); vec3 sky = mix(mix(uHill, uLow, smoothstep(0.02, 0.2, up)), uTop, smoothstep(0.2, 0.7, up));
  if (uHas < 0.5) return sky;
  vec2 p = (vAt.xz - uCore.xz) / uSpan, d = r.xz / uSpan; float a = dot(d, d), b = dot(p, d), c = dot(p, p) - 1.0;
  float t = (-b + sqrt(max(b * b - a * min(c, 0.0), 0.0))) / max(a, 1e-6);
  return textureCube(uEnv, vec3(vAt.x, uCore.y, vAt.z) + r * t - uCore).rgb * uEnvTint * uEnvScale;
}
void main() {
  float depth = texture2D(uBed, (vAt.xz - uBox.xy) / uBox.zw).r; if (depth < -0.25) discard;
  vec2 at = vAt.xz; float px = max(length(dFdx(at)), length(dFdy(at)));
  float gust = 0.45 + 1.1 * smoothstep(0.35, 0.65, texture2D(uTile, at / 70.0 - uWind * uTime * 0.012).b);   // ลมกระโชกเป็นหย่อม
  vec4 n1 = texture2D(uTile, at / 5.0 - uWind * uTime * 0.05), n2 = texture2D(uTile, at.yx / 17.0 - uWind.yx * uTime * 0.022);
  vec2 tilt = vec2(0.0), bent = at + (vec2(n2.b, texture2D(uTile, at / 23.0 + 0.4).b) - 0.5) * 1.1;   // สันคลื่นไม่เป็นเส้นตรงยาว
  for (int i = 0; i < ${waves.length}; i++) { vec4 w = uWave[i]; float k = length(w.xy); tilt += w.xy * w.w * cos(dot(w.xy, bent) - w.z * uTime) * exp(-k * k * px * px * 0.3); }
  tilt += (vec2(n1.b, n2.b) - 0.5) * 0.16; tilt *= gust * smoothstep(0.0, 0.35, depth);
  vec3 see = normalize(cameraPosition - vAt), n = normalize(vec3(-tilt.x, 1.0, -tilt.y)); float face = max(dot(n, see), 0.02);
  vec3 r = reflect(-see, n); r.y = abs(r.y) + 0.015;
  float way = max(depth, 0.0) * (1.0 + 0.75 / max(see.y, 0.25)); vec3 through = exp(-uAbsorb * way);   // แสงลงไปแล้วกลับขึ้นมา
  vec3 body = mix(uDeep * lit(1.0), uBedInk * lit(0.8) * (0.8 + 0.4 * n1.b), through);
  vec3 c = mix(body, mirror(normalize(r)), fresnel(face)) + uSun * glint(n, see, ${L.sharp.toFixed(1)}) * uGlint * smoothstep(0.05, 0.3, depth);
  float lap = 0.05 + 0.035 * sin(uTime * 0.9 + n2.b * 14.0), foam = smoothstep(0.045, 0.0, abs(depth - lap)) * smoothstep(0.42, 0.6, n1.b) * 0.5;
  float far = length(at - uBoil.xy) / uBoil.z, ring = texture2D(uTile, vec2(atan(at.y - uBoil.y, at.x - uBoil.x) * 1.5, far * far * 0.35 - uTime * 0.22)).b;   // ฟองแผ่ออกช้าลงตามรัศมี
  foam = max(foam, uBoil.w * smoothstep(0.62, 0.3, ring * 0.5 + n1.b * 0.2 + far * 0.24));
  gl_FragColor = vec4(mix(c, uFoam * lit(0.85), foam), 1.0);
${FINISH}
}`);
}

/** น้ำไหล : aFlow = [ขวาง ม., เวลาเดินทาง วิ, ฟอง, ขาด] · aBody = [ขวาง −1..1, ลึก ม.] · ไกลออกไปขยับเข้าหากล้องเล็กน้อย ไม่จมใต้พื้นหยาบ */
export function flowMaterial(light) {
  const own = { uDeep: { value: new Color(light.ink.murk) }, uBedInk: { value: new Color(light.ink.bed) }, uAbsorb: { value: new Vector3(...L.absorb) } };
  return make(light, own, `attribute vec4 aFlow; attribute vec2 aBody; varying vec4 vFlow; varying vec2 vBody; varying vec3 vAt; varying vec3 vUp;
#include <common>
#include <fog_pars_vertex>
void main() { vFlow = aFlow; vBody = aBody; vAt = position; vUp = normal; vec4 mvPosition = viewMatrix * vec4(position, 1.0); float len = length(mvPosition.xyz);
  mvPosition.xyz *= 1.0 - clamp((len - 24.0) * 0.022, 0.0, 3.2) / len; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, `
uniform vec3 uDeep; uniform vec3 uBedInk; uniform vec3 uAbsorb; varying vec4 vFlow; varying vec2 vBody; varying vec3 vAt; varying vec3 vUp;
void main() {
  float white = vFlow.z, side = abs(vBody.x), go = vFlow.y - uTime;
  float a = texture2D(uTile, vec2(vFlow.x * 0.16, go * 0.23)).b, b = texture2D(uTile, vec2(vFlow.x * 0.43 + 0.31, (go - uTime * 0.08) * 0.61)).b, fine = texture2D(uTile, vec2(vFlow.x * 1.1, (go + uTime * 0.05) * 1.3)).b;
  float n = a * 0.45 + b * 0.35 + fine * 0.2, torn = vFlow.w + smoothstep(0.6, 1.0, side) * step(0.001, vFlow.w) * 0.42;
  if (torn > 0.0 && n < torn * 0.92) discard;
  vec3 see = normalize(cameraPosition - vAt), up = normalize(vUp); if (dot(up, see) < 0.0) up = -up;
  vec3 nor = normalize(up + vec3(a - 0.5, 0.0, b - 0.5) * (0.22 + 0.5 * white)); float face = max(dot(nor, see), 0.02);
  vec3 r = reflect(-see, nor); float high = abs(r.y);
  vec3 sky = mix(mix(uHill, uLow, smoothstep(0.05, 0.35, high)), uTop, smoothstep(0.3, 0.8, high));
  vec3 body = mix(uDeep * lit(0.9), uBedInk * lit(0.7) * (0.9 + 0.2 * fine), exp(-uAbsorb * vBody.y * 2.2));
  vec3 c = mix(body, sky, fresnel(face)) + uSun * glint(nor, see, 90.0) * 0.35 * uGlint;
  float edge = mix(0.74, 0.27, pow(white, 0.62)), foam = smoothstep(edge - 0.1, edge + 0.12, n + 0.05 * white);
  foam = max(foam, white * white * 0.45);
  vec3 froth = uFoam * lit(0.1 + 0.5 * max(dot(up, uSunDir), 0.0)) * (0.55 + 0.75 * n);
  gl_FragColor = vec4(mix(c, froth, foam), 1.0);
${FINISH}
}`, { side: 2 });
}
