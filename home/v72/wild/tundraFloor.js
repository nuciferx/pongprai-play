// tundraFloor.js — ทับวัสดุพื้นของแผนที่ใหญ่ด้วยลายทุนดรา เขตหญ้าเขียว และเขตหิมะ (เขตมาจาก biome.js) (ทำงานต่อท้าย onBeforeCompile เดิม) · ที่ชันยังเป็นหิน ทางเดินยังเป็นดิน
import { Color } from 'three';
import { BIO_GLSL, FRESH, LOAM, LUSH, SNOW, SNOW_SHADE, bioUniforms } from './biomeView.js';
import { TUNDRA as T } from './configTundra.js';

const n = (v) => v.toFixed(4), { cell, wide, deep } = T.crack, { wave: [W0, W1], from: [LOW, FULL] } = T.hay;
const HEAD = `${BIO_GLSL}varying float vUpright; ${Object.keys(T.ink).map((k) => `uniform vec3 uT_${k};`).join(' ')}
vec2 tundraHash(vec2 p) { return vec2(coverHash(p), coverHash(p + 19.7)); }
/** ระยะถึงขอบก้อนดินที่แตก (Voronoi) */
float tundraEdge(vec2 p) {
  vec2 i = floor(p), f = fract(p), near = vec2(0.0); float low = 9.0, edge = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 r = vec2(float(x), float(y)) + tundraHash(i + vec2(float(x), float(y))) - f; float d = dot(r, r); if (d < low) { low = d; near = r; } }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 r = vec2(float(x), float(y)) + tundraHash(i + vec2(float(x), float(y))) - f; if (dot(r - near, r - near) > 0.0001) edge = min(edge, dot(0.5 * (near + r), normalize(r - near))); }
  return edge;
}
`;
const PAINT = `
      float tHay = smoothstep(${n(LOW)}, ${n(FULL)}, coverNoise(vFloor * ${n(W0)} + 3.7) * 0.62 + coverNoise(vFloor * ${n(W1)} + 11.3) * 0.38);
      vec3 tFine = texture2D(uTile, vFloor.yx / 1.7 + 0.13).rgb;
      float tMoss = coverNoise(vFloor * 0.37 + 23.0) * 0.6 + coverNoise(vFloor * 1.3 + 5.1) * 0.4 + (a.b - 0.5) * 0.3, tRust = coverNoise(vFloor * 0.24 + 51.0) * 0.55 + coverNoise(vFloor * 1.1 + 13.0) * 0.45 + (b.b - 0.5) * 0.3, tSpot = coverNoise(vFloor * 2.2 + 71.0) * 0.55 + coverNoise(vFloor * 6.5 + 2.0) * 0.45 + (tFine.r - 0.46) * 0.35;
      vec3 tundra = mix(uT_peat, uT_moss, smoothstep(0.4, 0.58, tMoss + (tFine.r - 0.46) * 0.25));
      tundra = mix(tundra, uT_rust, 0.7 * smoothstep(0.54, 0.7, tRust + (tFine.r - 0.46) * 0.2));
      tundra = mix(tundra, uT_lichen, 0.6 * smoothstep(0.6, 0.74, tSpot) * (1.0 - tHay));
      tundra = mix(tundra, uT_hay, 0.8 * tHay) * (0.55 + 0.95 * mix(a.g, a.r, 0.35 + 0.5 * tHay)) * (0.62 + 0.8 * tFine.r);
      vec2 tAt = (vFloor + (vec2(a.b, b.b) - 0.5) * 0.9) / ${n(cell)}; float tFar = 1.0 - smoothstep(0.02, 0.12, fwidth(tAt.x) + fwidth(tAt.y));
      tundra = mix(tundra, uT_crack, ${n(deep)} * tFar * (1.0 - 0.75 * tHay) * smoothstep(${n(wide)}, ${n(wide * 0.15)}, tundraEdge(tAt)));
      tundra = mix(tundra, uT_stone * (0.5 + 0.6 * a.g), 0.8 * smoothstep(0.7, 0.8, a.g) * (1.0 - tHay));
      vec2 bio = bioAt(vFloor); float bRag = (coverNoise(vFloor * 0.55 + 31.0) - 0.5) * 0.5 + (coverNoise(vFloor * 1.9 + 8.0) - 0.5) * 0.3 + (tFine.r - 0.46) * 0.3;
      float bGreen = smoothstep(0.34, 0.62, bio.r + bRag * 0.9), bSnow = smoothstep(0.3, 0.52, bio.g + bRag * 0.85);
      vec3 meadow = mix(${LUSH}, ${FRESH}, smoothstep(0.3, 0.72, coverNoise(vFloor * 0.31 + 61.0) * 0.6 + coverNoise(vFloor * 1.7 + 9.0) * 0.4)) * (0.5 + 0.55 * a.r + 0.75 * tFine.r);
      meadow = mix(meadow, ${LOAM} * (0.6 + 0.9 * a.g), 0.7 * smoothstep(0.62, 0.76, coverNoise(vFloor * 0.8 + 44.0) * 0.6 + tFine.r * 0.4));
      tundra = mix(tundra, meadow, bGreen);
      float tShow = (1.0 - dirt) * (1.0 - 0.6 * drift) * smoothstep(0.76, 0.88, vUpright);
      diffuseColor.rgb = mix(diffuseColor.rgb, tundra, 0.92 * tShow);
      vec3 white = mix(${SNOW_SHADE}, ${SNOW}, smoothstep(0.25, 0.7, coverNoise(vFloor * 0.7 + 17.0) * 0.55 + coverNoise(vFloor * vec2(2.6, 1.2)) * 0.25 + a.b * 0.25)) * (0.93 + 0.14 * tFine.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, white, bSnow * (1.0 - 0.62 * dirt) * smoothstep(0.6, 0.8, vUpright + bRag * 0.1) * 0.96);`;
const MARK = 'drift * 0.95);';   // บรรทัดท้ายของ FLOOR_SNOW (mood/cover.js)
export function tundraFloor(mat) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    Object.assign(sh.uniforms, bioUniforms());
    for (const [k, c] of Object.entries(T.ink)) sh.uniforms[`uT_${k}`] = { value: new Color(c) };
    sh.vertexShader = 'varying float vUpright;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvUpright = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${HEAD}void main() {`).replace(MARK, MARK + PAINT);
  };
  mat.customProgramCacheKey = () => `${key}-tundra`;
  return mat;
}
