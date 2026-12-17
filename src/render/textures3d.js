// textures3d.js — เทกเจอร์พื้น 3D สร้างด้วยโค้ดล้วน (กำหนดผลได้ · ไม่มีไฟล์ภาพ · ไม่ใช้ Math.random) + วัสดุพื้นที่อ่านเทกเจอร์จาก atlas
// atlas 4×4 ช่อง ช่องละ 96 px ครอบ 6 หน่วยโลก (16 px ต่อหน่วย) · NearestFilter ไม่มี mipmap · shader วนซ้ำ (fract) ตามพิกัดโลก
// ฝาบนสลับ 4 ท่า (กลับแกน x/y ไม่หมุน เพราะหมุนแล้วขอบไม่ต่อ) ตาม hash ของแผ่นที่วน · ลายเม็ดเล็กในเทกเจอร์ · หย่อมโทนใหญ่คำนวณใน shader จากพิกัดโลก (ไม่วนซ้ำ)
// ผนังกลับแนวนอนอย่างเดียว (ชั้นดินต้องนอน) · น้ำเลื่อนทีละเท็กเซล
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, DataTexture, Float32BufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, Object3D, Quaternion, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector2, Vector3 } from '../../vendor/three.module.js';
import { FARM_SOW, WEAR } from '../sim/gameDb.js';
import { S3, edgeIndex, isCliff, neighbor, tileHash } from '../sim/map.js';

// ====================== ค่าคงที่ ======================
export const TEX = Object.freeze({ size: 96, grid: 4, units: 6, scrollX: 2, scrollY: 1, patchStep: 0.12, patchA: 6, patchB: 13 });
/** ช่องใน atlas */
export const CELL = Object.freeze({
  grass: 0, upland: 1, forest: 2, mud: 3, marsh: 4, salt: 5, rockTop: 6, snow: 7, water: 8,
  soilU: 9, soilL: 10, rockU: 11, rockL: 12, edgeU: 13, edgeL: 14, rockSnow: 15,
});
/** โหมดสลับท่า : top = 4 ท่า · wall = กลับแนวนอน · water = ไม่สลับ + เลื่อน */
export const MODE = Object.freeze({ top: 0, wall: 1, water: 2 });
/** สีฐานของแต่ละช่อง (ใช้หาอัตราส่วน tint ให้โทนเท่าสีเดิมของช่อง) */
export const CELL_BASE = Object.freeze([
  '#79A84E', '#6E9E4A', '#4C7F3C', '#B38F5E', '#5B7F55', '#D9C99E', '#8F959C', '#E4E9EE', '#2FB5B2',
  '#8C6038', '#5B3E26', '#8E949B', '#5E646B', '#4A3626', '#2E2118', '#8F959C',
]);
const TONES = Object.freeze({
  grass: ['#6F9F48', '#79A84E', '#83B253'], upland: ['#668F42', '#6E9E4A', '#78A752'], forest: ['#3F7034', '#4C7F3C', '#548740'],
  mud: ['#A5834F', '#B38F5E', '#BF9C69'], marsh: ['#52754E', '#5B7F55', '#64895C'], salt: ['#D9C99E', '#E2D4AB', '#D1C095'],
  rockTop: ['#868C93', '#8F959C', '#99A0A7'], snow: ['#D3DAE2', '#E4E9EE', '#EEF2F6', '#F7F9FB'], water: ['#2BAAA8', '#2FB5B2', '#34BDB9'],
  soilU: ['#8C6038', '#98693E', '#80562F', '#92633A'], soilL: ['#5B3E26', '#664630', '#523620'],
  rockU: ['#8E949B', '#999FA6', '#838990', '#A2A8AE'], rockL: ['#5E646B', '#686E75', '#555B62'],
  edgeU: ['#4A3626', '#523C2A', '#42301F'], edgeL: ['#2E2118', '#34261C', '#281C14'],
});
const S = TEX.size;
const ATLAS = S * TEX.grid;

// ====================== ตัวช่วยวาด (กำหนดผลได้) ======================
const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lit = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const tones = (key) => TONES[key].map(hexRgb);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePainter(seed) {
  const data = new Uint8Array(S * S * 4), rnd = mulberry(seed * 7919 + 13), wrap = (v) => ((v % S) + S) % S;
  const set = (x, y, c) => { const i = (wrap(y) * S + wrap(x)) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  return { data, rnd, set, pick, int };
}

/** สนามสุ่มต่อเนื่องที่วนซ้ำได้ (value noise บนตาราง cells×cells) */
function noiseField(rnd, cells) {
  const g = Array.from({ length: cells * cells }, rnd), sm = (t) => t * t * (3 - 2 * t), m = (i) => ((i % cells) + cells) % cells;
  const at = (i, j) => g[m(j) * cells + m(i)];
  return (x, y) => {
    const fx = (x / S) * cells, fy = (y / S) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx, b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}

/** พื้นเป็นหย่อมสีตามชั้นโทน (pixel-art : แถบสีแข็ง ไม่ไล่เฉด) */
function blotch(p, palette, cells) {
  const n1 = noiseField(p.rnd, cells), n2 = noiseField(p.rnd, cells * 2 + 1);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = clamp01((n1(x, y) * 0.65 + n2(x, y) * 0.35 - 0.2) / 0.6);
      p.set(x, y, palette[Math.min(palette.length - 1, Math.floor(v * palette.length))]);
    }
  }
}

/** พื้นสีเดียว (หย่อมโทนใหญ่ให้ shader ทำตามพิกัดโลก จะได้ไม่เห็นลายซ้ำ) */
function solid(p, c) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p.set(x, y, c); }

/** จุดสี่เหลี่ยม w×h จำนวน count */
function scatter(p, count, colors, w = 1, h = 1) {
  for (let i = 0; i < count; i++) {
    const x = p.int(0, S - 1), y = p.int(0, S - 1), c = p.pick(colors);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) p.set(x + dx, y + dy, c);
  }
}

/** เส้นตั้ง (ใบหญ้า กก) ปลายสว่าง */
function blades(p, count, topColor, baseColor, minLen, maxLen) {
  for (let i = 0; i < count; i++) {
    const x = p.int(0, S - 1), y = p.int(0, S - 1), len = p.int(minLen, maxLen);
    for (let k = 0; k < len; k++) p.set(x, y + k, k === len - 1 ? topColor : baseColor);
  }
}

/** เส้นนอนสั้น ๆ (ริ้วคลื่น ริ้วทราย) */
function dashes(p, count, color, minLen, maxLen) {
  for (let i = 0; i < count; i++) {
    const x = p.int(0, S - 1), y = p.int(0, S - 1), len = p.int(minLen, maxLen);
    for (let k = 0; k < len; k++) p.set(x + k, y, color);
  }
}

/** ก้อนกลมรี (กรวด หิน) : ขอบล่างเข้ม มุมบนซ้ายสว่าง */
function pebble(p, cx, cy, rx, ry, base, hi, lo) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx + 0.5) + (dy * dy) / (ry * ry + 0.5) > 1) continue;
      p.set(cx + dx, cy + dy, dy === ry ? lo : dx + dy <= -rx ? hi : base);
    }
  }
}

function pebbles(p, count, rxMax, ryMax, base, hi, lo) {
  for (let i = 0; i < count; i++) pebble(p, p.int(0, S - 1), p.int(0, S - 1), p.int(1, rxMax), p.int(1, ryMax), base, hi, lo);
}

/** รอยแตก : เดินสุ่มทีละพิกเซล เอนตามทิศ bias */
function crack(p, x, y, steps, color, biasX, biasY, light) {
  for (let i = 0; i < steps; i++) {
    p.set(x, y, color);
    if (light) p.set(x + 1, y + 1, light);
    const r = p.rnd();
    x += r < 0.5 ? biasX : r < 0.75 ? 1 : -1;
    y += r >= 0.5 && r < 0.75 ? 0 : biasY;
  }
}

/** แถบชั้นนอน : ความหนาสุ่ม คลื่นเล็กน้อยตามแกน x (คาบลงตัวจึงวนซ้ำได้) · ขอบแถบมีเส้นเข้ม */
function strata(p, palette, minT, maxT, waveAmp) {
  const idx = new Array(S).fill(0), phase = p.rnd() * 6.28, k = p.int(1, 2);
  for (let y = 0, prev = -1; y < S;) {
    const t = p.int(minT, maxT);
    let tone = p.int(0, palette.length - 1);
    if (tone === prev) tone = (tone + 1) % palette.length;
    for (let i = 0; i < t && y < S; i++, y++) idx[y] = tone;
    prev = tone;
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const row = (y + Math.round(Math.sin((x / S) * 6.283 * k + phase) * waveAmp) + S) % S, edge = idx[row] !== idx[(row + S - 1) % S];
      p.set(x, y, edge ? lit(palette[idx[row]], 0.84) : palette[idx[row]]);
    }
  }
}

// ====================== ลายผิวบน ======================
const paintGrass = (p) => {
  solid(p, tones('grass')[1]);
  blades(p, 150, hexRgb('#98C762'), hexRgb('#5F8F3C'), 2, 3);
  scatter(p, 3, [hexRgb('#EADB7A')], 1, 1); scatter(p, 3, [hexRgb('#F0EEDF')], 1, 1); scatter(p, 3, [hexRgb('#DE9AAE')], 1, 1);
};
const paintUpland = (p) => {
  solid(p, tones('upland')[1]);
  blades(p, 90, hexRgb('#9AAA58'), hexRgb('#58853A'), 2, 3);
  scatter(p, 16, [hexRgb('#9A9A8C'), hexRgb('#827F72')], 2, 1);
};
const paintForest = (p) => {
  solid(p, tones('forest')[1]);
  scatter(p, 44, [hexRgb('#6B5532'), hexRgb('#7A6238'), hexRgb('#8C7A3E')], 2, 1);
  scatter(p, 18, [hexRgb('#335E2C')], 3, 2);
  blades(p, 40, hexRgb('#6FA050'), hexRgb('#2F5A2A'), 2, 3);
};
const paintMud = (p) => {
  solid(p, tones('mud')[1]);
  dashes(p, 16, hexRgb('#9A7A4C'), 5, 10);
  scatter(p, 7, [hexRgb('#8F7048')], 3, 2);
  pebbles(p, 22, 2, 1, hexRgb('#8E7450'), hexRgb('#CDB285'), hexRgb('#6F5838'));
};
const paintMarsh = (p) => {
  solid(p, tones('marsh')[1]);
  for (let i = 0; i < 6; i++) pebble(p, p.int(0, S - 1), p.int(0, S - 1), p.int(3, 5), p.int(2, 3), hexRgb('#3F6B66'), hexRgb('#7FB0A8'), hexRgb('#34585A'));
  blades(p, 26, hexRgb('#A9B86A'), hexRgb('#3E6A3C'), 3, 5);
};
/** เซลล์ voronoi วนซ้ำได้ : เส้นรอยแตกคือจุดที่ระยะใกล้สุด 2 อันดับต่างกันน้อย */
function paintSalt(p) {
  const pts = Array.from({ length: 14 }, () => [p.rnd() * S, p.rnd() * S]), pal = tones('salt'), edge = hexRgb('#BBA878');
  const wd = (a, b) => { const d = Math.abs(a - b); return Math.min(d, S - d); };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ds = pts.map((q, i) => [Math.hypot(wd(x, q[0]), wd(y, q[1])), i]).sort((a, b) => a[0] - b[0]);
      p.set(x, y, ds[1][0] - ds[0][0] < 1.5 ? edge : pal[ds[0][1] % pal.length]);
    }
  }
  scatter(p, 10, [hexRgb('#FFFBEA')], 1, 1); scatter(p, 14, [hexRgb('#C2B181')], 1, 1);
}
const paintRockTop = (p) => {
  solid(p, tones('rockTop')[1]);
  for (let i = 0; i < 7; i++) crack(p, p.int(0, S - 1), p.int(0, S - 1), p.int(14, 30), hexRgb('#6A7077'), 1, p.rnd() < 0.5 ? 1 : 0, hexRgb('#A9AFB5'));
  scatter(p, 30, [hexRgb('#A9AFB6')], 2, 1); scatter(p, 30, [hexRgb('#7A8087')], 2, 1);
};
/** หินยอดเขาที่มีหิมะค้างเป็นหย่อม (ชั้นใต้แนวหิมะ) */
const paintRockSnow = (p) => {
  paintRockTop(p);
  for (let i = 0; i < 9; i++) pebble(p, p.int(0, S - 1), p.int(0, S - 1), p.int(5, 11), p.int(3, 6), hexRgb('#E6EBF0'), hexRgb('#FFFFFF'), hexRgb('#B4BECA'));
  scatter(p, 26, [hexRgb('#EEF2F6')], 2, 1);
};
const paintSnow = (p) => {
  solid(p, tones('snow')[1]);
  dashes(p, 20, hexRgb('#FFFFFF'), 5, 12); dashes(p, 14, hexRgb('#C3CCD7'), 4, 9);
  scatter(p, 10, [hexRgb('#9AA2AB')], 2, 1); scatter(p, 8, [hexRgb('#FFFFFF')], 1, 1);
};
const paintWater = (p) => {
  blotch(p, tones('water'), 4);
  for (let i = 0; i < 24; i++) {
    const x = p.int(0, S - 1), y = p.int(0, S - 1), len = p.int(4, 9);
    for (let k = 0; k < len; k++) { p.set(x + k, y, hexRgb('#58CFCB')); if (k > 0 && k < len - 2) p.set(x + k + 1, y + 1, hexRgb('#259C9A')); }
  }
  scatter(p, 7, [hexRgb('#BFEFEA')], 1, 1);
};

// ====================== ลายผนัง (แถบชั้นนอน ต่อเนื่องตาม y โลก) ======================
const wallStones = (p, count, base, hi, lo, specks, speckColor) => { pebbles(p, count, 4, 2, hexRgb(base), hexRgb(hi), hexRgb(lo)); scatter(p, specks, [hexRgb(speckColor)], 1, 1); };
const paintSoilU = (p) => { strata(p, tones('soilU'), 5, 10, 1.5); wallStones(p, 7, '#7C6A55', '#A6937A', '#5B4C3B', 40, '#6C4A2B'); scatter(p, 8, [hexRgb('#B58A5C')], 3, 1); };
const paintSoilL = (p) => { strata(p, tones('soilL'), 6, 12, 1.5); wallStones(p, 11, '#6F6559', '#8D8374', '#4A4238', 40, '#3F2A19'); };
const wallCracks = (p, n, color) => { for (let i = 0; i < n; i++) crack(p, p.int(0, S - 1), p.int(0, S - 1), p.int(8, 16), hexRgb(color), 0, 1, null); };
const paintRockU = (p) => { strata(p, tones('rockU'), 8, 14, 1); wallCracks(p, 5, '#6B7178'); scatter(p, 24, [hexRgb('#B0B6BC')], 2, 1); };
const paintRockL = (p) => { strata(p, tones('rockL'), 8, 14, 1); wallCracks(p, 5, '#40454B'); scatter(p, 24, [hexRgb('#767C83')], 2, 1); };
const paintEdgeU = (p) => { strata(p, tones('edgeU'), 6, 12, 1.5); wallStones(p, 5, '#5E5143', '#7A6C5B', '#3A2F25', 20, '#33261A'); };
const paintEdgeL = (p) => { strata(p, tones('edgeL'), 6, 12, 1.5); wallStones(p, 5, '#41352B', '#58493B', '#241A12', 20, '#1F150E'); };

const PAINTERS = [
  paintGrass, paintUpland, paintForest, paintMud, paintMarsh, paintSalt, paintRockTop, paintSnow, paintWater,
  paintSoilU, paintSoilL, paintRockU, paintRockL, paintEdgeU, paintEdgeL, paintRockSnow,
];

// ====================== atlas + วัสดุ ======================
export function buildAtlas() {
  const atlas = new Uint8Array(ATLAS * ATLAS * 4);
  PAINTERS.forEach((paint, cell) => {
    const p = makePainter(cell + 1), ox = (cell % TEX.grid) * S, oy = Math.floor(cell / TEX.grid) * S;
    paint(p);
    for (let y = 0; y < S; y++) atlas.set(p.data.subarray(y * S * 4, (y + 1) * S * 4), ((oy + y) * ATLAS + ox) * 4);
  });
  const tex = new DataTexture(atlas, ATLAS, ATLAS, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const GLSL_DEFS = `
uniform sampler2D uTerrainAtlas; uniform float uTexTime;
varying vec3 vTex; varying vec2 vWuv; varying vec4 vFog;
float thash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float tnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(thash(i), thash(i + vec2(1.0, 0.0)), f.x), mix(thash(i + vec2(0.0, 1.0)), thash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 terrainAlbedo() {
  float cell = floor(vTex.x + 0.5), mode = floor(vTex.y + 0.5), N = ${S}.0;
  vec2 w = vWuv;
  if (mode > 1.5) w += vec2(floor(uTexTime * ${TEX.scrollX}.0), floor(uTexTime * ${TEX.scrollY}.0)) / N;
  vec2 id = floor(w), f = fract(w);
  float r = thash(id + cell * 3.7);
  if (mode < 0.5) {
    if (r > 0.5) f.x = 1.0 - f.x;
    if (fract(r * 7.31) > 0.5) f.y = 1.0 - f.y;
  } else if (mode < 1.5) { if (r > 0.5) f.x = 1.0 - f.x; }
  vec2 t = min(floor(f * N), N - 1.0), org = vec2(mod(cell, ${TEX.grid}.0), floor(cell / ${TEX.grid}.0)) * N;
  vec3 c = texture2D(uTerrainAtlas, (org + t + 0.5) / ${ATLAS}.0).rgb;
  if (mode < 0.5) {
    vec2 q = (floor(w * N) + 0.5) / N + cell * 7.0;
    float n = clamp((0.65 * tnoise(q * ${TEX.patchA}.0) + 0.35 * tnoise(q * ${TEX.patchB}.0) - 0.2) / 0.6, 0.0, 0.999);
    c *= 1.0 + (floor(n * 3.0) - 1.0) * ${TEX.patchStep};
  }
  return c;
}`;

/** จุดเกาะใน shader พื้น : ก่อนผสมหมอก สี vec3 tAlb (เทกเจอร์ × tint) แก้ได้ที่บรรทัดนี้ (weather3d แทนที่ด้วยโค้ดฤดู) */
export const TERRAIN_HOOK = '// terrain-albedo-hook';

/** วัสดุพื้น : atlas เทกเจอร์ × tint จาก vertex color แล้วผสมสีหมอก (aFog rgb + a = สัดส่วน) · setTime(วินาที) ขยับน้ำ */
export function createTerrainMaterial(roughness, metalness) {
  const atlas = buildAtlas(), uniforms = { uTerrainAtlas: { value: atlas }, uTexTime: { value: 0 } };
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness, metalness });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aTex; attribute vec2 aWuv; attribute vec4 aFog;\nvarying vec3 vTex; varying vec2 vWuv; varying vec4 vFog;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTex = aTex; vWuv = aWuv; vFog = aFog;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_DEFS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 tAlb = terrainAlbedo() * vColor.rgb;\n${TERRAIN_HOOK}\n#ifdef USE_FOG\ndiffuseColor.rgb = tAlb;\n#else\ndiffuseColor.rgb = mix(tAlb, vFog.rgb, vFog.a);\n#endif`)
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vFog.a);\n#endif');   // มุมมองตัวละคร : ช่องที่ยังไม่เห็น = หมอกสีเดียวกับขอบฟ้า
  };
  material.customProgramCacheKey = () => 'terrain3d-atlas';
  return { material, setTime: (sec) => { uniforms.uTexTime.value = sec; }, dispose: () => { atlas.dispose(); material.dispose(); } };
}

// ====================== ใบไม้โยกตามลม (ทุ่งข้าว) ======================
/** วัสดุของ InstancedMesh ต้นพืช : คลื่นลมเคลื่อนตามทิศ wind.dir ผ่านตำแหน่งโลกของ instance · ใบงอมากที่ปลาย (สูง² เทียบ height) · ยอดคลื่นสว่างขึ้น (แสงวาวบนทุ่ง)
 *  wind = { amp เอนสุดที่ปลาย (หน่วยโลก), speed, len ความยาวคลื่น, dir [x, z], flutter สั่นถี่, sheen } · เวลา : material.userData.wind.uTime.value (วินาที) */
export const WIND_HOOK = '// wind-world-hook';   // จุดเกาะ : mvPosition ตรงนี้ = ตำแหน่งหลัง instance + ลม ก่อนเข้ากล้อง (weather3d แทนที่ด้วยโค้ดฤดู)
export function createWindMaterial(height, wind) {
  const mat = new MeshStandardMaterial({ flatShading: true, roughness: 0.85, vertexColors: true }), f = (v) => v.toFixed(4);
  const uni = { uTime: { value: 0 }, uWindDir: { value: new Vector2(...wind.dir).normalize() } };
  const vert = `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  vec2 wp = instanceMatrix[3].xz; float sc = length(instanceMatrix[1].xyz);
#else
  vec2 wp = vec2(0.0); float sc = 1.0;
#endif
float wh = clamp(transformed.y / ${f(height)}, 0.0, 1.0);
float wv = dot(wp, uWindDir) / ${f(wind.len)} * 6.2832 - uTime * ${f(wind.speed)};
float gust = 0.55 + 0.45 * sin(wv) + 0.2 * sin(wv * 2.3 + wp.x * 3.1);
float bend = wh * wh * sc * ${f(wind.amp)} * (gust + ${f(wind.flutter)} * sin(uTime * 6.0 + wp.x * 9.0 + wp.y * 7.0));
mvPosition.xz += uWindDir * bend; mvPosition.y -= abs(bend) * wh * 0.4;
vSheen = ${f(wind.sheen)} * max(0.0, sin(wv)) * wh;
${WIND_HOOK}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
  mat.userData.wind = uni;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'uniform float uTime; uniform vec2 uWindDir; varying float vSheen;\n' + sh.vertexShader.replace('#include <project_vertex>', vert);
    sh.fragmentShader = 'varying float vSheen;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1.0 + vSheen;');
  };
  return mat;
}

// ====================== นา : ผืนดินวงรี + ต้นพืชหนาแน่นโยกตามลม (H7) ======================
// โหมดเดิมเท่านั้น (นาดำ ข้าวสาลี) · พื้นที่เพาะปลูกของโลกหลังล่มอยู่ที่หัวข้อ "แปลงไถ"
/** ผืน (หน่วยโลก) : axes = แกนยาว/แกนสั้น · wobble = ขอบเบี้ยว · rings = [สัดส่วนรัศมี, สูง, สี] จากกลางไปตีนขอบ · grow = สัดส่วนผืนตามขั้นก่อสร้าง [เริ่ม, ถึง] · rim = จุดขอบ */
const FIELD_GROUND = Object.freeze({
  axes: [0.8, 0.56], wobble: 0.025, rim: 48, salt: 71,
  grow: Object.freeze({ clearing: [0.3, 0.5], framing: [0.5, 0.75], finishing: [0.75, 1] }),
  paddy: Object.freeze([[0, 0.025, '#6A5238'], [0.78, 0.025, '#6F563B'], [0.86, 0.02, '#5E4C34'], [0.9, 0.07, '#7A7E42'], [0.98, 0.07, '#86904A'], [1.1, 0.005, '#6F8C3F']]),
  wheat: Object.freeze([[0, 0.02, '#7C6243'], [0.82, 0.02, '#836A47'], [0.97, 0.012, '#7D7A45'], [1.12, 0.004, '#6F8C3F']]),
});
/** ต้นพืช : gap = ระยะกอ · rows = เรียงเป็นแถว (ไม่สุ่มเหลื่อม · ปักดำและเกี่ยวไล่ทีละแถวแบบงูเลื้อย) · stubble = ตอซังหลังเกี่ยว { scale, color } (null = ไม่วาด) · fill = ส่วนของรัศมีที่มีกอ · blade = [รัศมี, สูง] · blades = ใบ/ต้นต่อกอ · tilt = มุมเอน · head = รวง [รัศมี, ยาว] (null = ไม่มี)
 *  young/gold = สีอ่อน/สุก · colorCurve = ยกกำลังของ grow ตอนผสมสี · minScale = ขนาดตอนเพิ่งงอก · jitter = สีต่างรายกอ · root = ความสว่างโคน */
const FIELD_PLANT = Object.freeze({
  paddy: Object.freeze({ gap: 0.1, rows: true, fill: 0.8, blade: [0.014, 0.24], blades: 6, tilt: 0.3, head: null, young: '#8CC45A', gold: '#DDBE4E', colorCurve: 2, minScale: 0.32, jitter: 0.06, root: 0.55, stubble: Object.freeze({ scale: 0.2, color: '#B49C5C' }) }),
  wheat: Object.freeze({ gap: 0.055, rows: false, fill: 0.9, blade: [0.009, 0.3], blades: 4, tilt: 0.18, head: [0.016, 0.07], young: '#A6C76A', gold: '#E7C25A', colorCurve: 1.6, minScale: 0.15, jitter: 0.08, root: 0.6 }),
});
/** ลม (ทุกนาใช้ร่วม) : amp = เอนสุดที่ปลาย · speed · len = ความยาวคลื่น · dir · flutter · sheen = สว่างที่ยอดคลื่น · height = ความสูงที่ถือว่าเป็นปลาย */
const FIELD_WIND = Object.freeze({ amp: 0.07, speed: 1.6, len: 1.4, dir: [0.8, 0.6], flutter: 0.18, sheen: 0.16, height: 0.3 });
const RIPE_CROP = 3, GROW_STEP = 50, TWO_PI = Math.PI * 2;
const fieldPhase = (id) => tileHash(Number(id) || 0, 7, FIELD_GROUND.salt) * TWO_PI;

/** รัศมีขอบวงรีที่มุม a : หมุนตามเฟสของ site · ขอบเบี้ยวคลื่นเดียวจาง ๆ */
function fieldEdge(a, phase) {
  const [A, B] = FIELD_GROUND.axes, u = a - phase;
  return (A * B) / Math.hypot(B * Math.cos(u), A * Math.sin(u)) * (1 + FIELD_GROUND.wobble * Math.sin(3 * a + phase));
}

/** ผืนแปลงของ site : วงแหวนจากกลางถึงตีนขอบ · ขยายตามขั้นก่อสร้าง · rel(x, z) = ความสูงพื้นเทียบจุดวาง */
export function fieldGeometry(site, kind, rel) {
  const range = FIELD_GROUND.grow[site.stage], k = range ? range[0] + (range[1] - range[0]) * Math.max(0, Math.min(1, site.progress)) : 1, phase = fieldPhase(site.id);
  const rings = FIELD_GROUND[kind] || FIELD_GROUND.wheat, cols = rings.map((r) => new Color(r[2])), pos = [], col = [];
  const at = (i, ring) => { const a = (i / FIELD_GROUND.rim) * TWO_PI, [f, h] = rings[ring], r = fieldEdge(a, phase) * k * f, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, (rel ? rel(x, z) : 0) + h, z]; };
  const put = (p, c) => { pos.push(...p); col.push(cols[c].r, cols[c].g, cols[c].b); };
  for (let i = 0; i < FIELD_GROUND.rim; i++) {
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const a0 = at(i, ring), b0 = at(i + 1, ring), a1 = at(i, ring + 1), b1 = at(i + 1, ring + 1);
      put(a0, ring); put(b1, ring + 1); put(a1, ring + 1);
      if (ring) { put(a0, ring); put(b0, ring); put(b1, ring + 1); }
    }
  }
  return fieldMeshGeometry(pos, col);
}

function fieldMeshGeometry(pos, col) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** กอพืช : ใบ/ต้นแหลมเปิดก้นเอนออกรอบโคน (+ รวงที่ปลายถ้ามี head) · สีต่อ vertex มืดที่โคนสว่างที่ปลาย */
function plantGeometry(P) {
  const pos = [], m = new Matrix4(), q = new Quaternion(), [r, h] = P.blade, add = (g) => pos.push(...g.applyMatrix4(m.makeRotationFromQuaternion(q)).attributes.position.array);
  for (let i = 0; i < P.blades; i++) {
    const a = (i / P.blades) * TWO_PI;
    q.setFromAxisAngle(new Vector3(Math.cos(a + Math.PI / 2), 0, Math.sin(a + Math.PI / 2)), i === 0 ? P.tilt * 0.2 : P.tilt * (0.7 + 0.3 * (i % 2)));
    add(new ConeGeometry(r, h, 3, 1, true).toNonIndexed().translate(0, h / 2, 0));
    if (P.head) add(new ConeGeometry(P.head[0], P.head[1], 4, 1).toNonIndexed().rotateX(Math.PI).translate(0, h - P.head[1] * 0.2, 0));
  }
  const col = [];
  for (let i = 1; i < pos.length; i += 3) { const v = P.root + (1 - P.root) * Math.min(1, Math.max(0, pos[i] / h)); col.push(v, v, v); }
  return fieldMeshGeometry(pos, col);
}

let fieldShared = null;
const fieldParts = () => (fieldShared ??= { mat: createWindMaterial(FIELD_WIND.height, FIELD_WIND), geo: {}, tmp: new Object3D(), col: new Color(), base: new Color() });
const plantGeo = (kind) => (fieldParts().geo[kind] ??= plantGeometry(FIELD_PLANT[kind] || FIELD_PLANT.wheat));
/** วัสดุต้นพืชในนา (ใช้ร่วมทุกนา) : weather3d แปะ shader ฤดู */
export const fieldMaterial = () => fieldParts().mat;
/** เวลาของลม (วินาที) : เรียกทุกเฟรม */
export const tickFields = (t) => { if (fieldShared) fieldShared.mat.userData.wind.uTime.value = t; };

/** จุดกอทั้งผืน (พิกัดสัมพัทธ์กลางช่อง · u v = พิกัดตามแกนยาว/สั้นของนา) : กริดหกเหลี่ยมในวงรี (rows = แถวตรงตามแกนยาว · ไม่ใช่ = เหลื่อมสุ่ม)
 *  sow = ลำดับปลูก · reap = ลำดับที่ยังเหลือตอนเกี่ยว (กอท้ายรายการถูกเกี่ยวก่อน) · rows : ปักดำไล่จากปลาย +u ถอยไป −u ทีละแนวขวาง สลับทางแบบงูเลื้อย · เกี่ยวไล่จาก −u ไป +u */
function plantSpots(P, phase) {
  const out = [], g = P.gap, n = Math.ceil(FIELD_GROUND.axes[0] / (g * 0.866)), c = Math.cos(phase), s = Math.sin(phase), jit = P.rows ? 0 : 0.6;
  for (let r = -n; r <= n; r++) for (let k = -n * 2; k <= n * 2; k++) {
    const h = tileHash(r, k, 13), u = (k + (P.rows ? 0 : (r & 1) * 0.5)) * g + (h - 0.5) * g * jit, v = r * g * (P.rows ? 1 : 0.866) + (tileHash(k, r, 17) - 0.5) * g * jit;
    const x = u * c - v * s, z = u * s + v * c, snake = k & 1 ? -r : r;
    if (Math.hypot(x, z) < fieldEdge(Math.atan2(z, x), phase) * P.fill) out.push({ x, z, u, v, s: 0.8 + 0.4 * tileHash(r, k, 29), rot: h * TWO_PI, j: tileHash(k, r, 31) - 0.5, sow: P.rows ? -k * ROW_KEY + snake : tileHash(r, k, 41), reap: P.rows ? k * ROW_KEY - snake : u });
  }
  return { sow: [...out].sort((p, q) => p.sow - q.sow), reap: [...out].sort((p, q) => q.reap - p.reap) };
}
const ROW_KEY = 1000;

// ====================== นาดำ : แปลงกล้า น้ำในนา ฟ่อนข้าวบนคันนา ที่ยืนของชาวไร่ ======================
/** ค่าภาพนาดำ (หน่วยโลก · พิกัดในนา u ตามแกนยาว v ตามแกนสั้น)
 *  bed = แปลงกล้ามุมนา : at = กลางแปลง [u, v] · size = [ยาว, กว้าง] · gap = ระยะกล้า · scale = [เพิ่งงอก, พร้อมถอน] · soil = สีดินแปลง (ยกสูง lift) · young = สีกล้า
 *  water = น้ำในนา : reach = สัดส่วนรัศมีขอบ · rings × rim = ความละเอียด · base = ผิวโคลน · level = ผิวน้ำเหนือโคลน · drained = น้ำที่เหลือตอนข้าวสุก (ระบายก่อนเกี่ยว)
 *          opacity = ทึบเมื่อน้ำเต็ม (ไขน้ำค่อย ๆ ทึบขึ้นตามงาน โคลนจางหายใต้น้ำ) · min = น้อยกว่านี้ไม่วาด
 *  sheaf = ฟ่อนข้าวบนคันนา : max = ฟ่อนที่วาดได้สูงสุด · ring = สัดส่วนรัศมี (บนคันนา) · lift = สูงคันนา · from = มุมเริ่ม (จากแกน +v) · step = มุมระหว่างฟ่อน · size = [รัศมี, สูง] · lean = เอนสุ่ม · color = [โคน, เชือก, รวง]
 *  stand = ที่ยืนชาวไร่ : back = ระยะจากกอที่กำลังดำ/เกี่ยว · side = ระยะข้างแปลงกล้า · passes = จำนวนแนวที่เดินทำเทือก · sweep = [สัดส่วนแกนยาว, แกนสั้น] ที่เดินทำเทือก */
const PADDY_VIEW = Object.freeze({
  bed: Object.freeze({ at: [-0.46, 0.2], size: [0.26, 0.15], gap: 0.026, scale: [0.12, 0.42], soil: '#4B3A28', lift: 0.012, young: '#9BD35E' }),
  water: Object.freeze({ reach: 0.86, rings: 3, rim: 40, base: 0.025, level: 0.008, drained: 0.35, color: '#7FA2A2', opacity: 0.92, min: 0.02 }),
  sheaf: Object.freeze({ max: 16, ring: 0.94, lift: 0.07, from: 0.3, step: 0.24, size: [0.045, 0.22], lean: 0.25, color: ['#A8935A', '#7A5A34', '#E0B848'] }),
  stand: Object.freeze({ back: 0.13, side: 0.14, passes: 4, sweep: [0.62, 0.5] }),
});
const PADDY_STEP = Object.freeze({ seedbed: 'seedbed', puddle: 'puddle', pull: 'pull', plant: 'plant' });
const FARM_TASK = Object.freeze({ seedbed: 'farm_seedbed', puddle: 'farm_puddle', pull: 'farm_pull', plant: 'farm_plant', harvest: 'farm_harvest' });
const LEVEL_STEP = 40, SEEDLING_STEP = 20;

/** น้ำในนาเต็มแค่ไหน 0..1 : ยังไม่ไขน้ำ = 0 · ทำเทือก = ตามงาน · ลงนาแล้ว = เต็ม · ข้าวสุก = ระบายเหลือ drained */
function wetOf(paddy, crop) {
  if (paddy.step === PADDY_STEP.seedbed) return 0;
  if (paddy.step === PADDY_STEP.puddle) return paddy.done;
  return crop === RIPE_CROP ? PADDY_VIEW.water.drained : 1;
}
/** กล้าในแปลงกล้ากี่ส่วน 0..1 : ตกกล้า = ตามงาน · ทำเทือก = เต็ม · ถอน = ที่เหลือ · หลังนั้น = ไม่มี */
function bedShare(paddy) {
  if (paddy.step === PADDY_STEP.seedbed) return paddy.done;
  if (paddy.step === PADDY_STEP.puddle) return 1;
  return paddy.step === PADDY_STEP.pull ? 1 - paddy.done : 0;
}

/** ผิวน้ำ (พิกัดสัมพัทธ์จุดวาง) : จานวงรีตามขอบนา ผิวตามพื้น (rel) สูงเหนือโคลน level */
function waterGeometry(phase, rel) {
  const W = PADDY_VIEW.water, pos = [];
  const at = (i, ring) => {
    const a = (i / W.rim) * TWO_PI, r = fieldEdge(a, phase) * W.reach * (ring / W.rings), x = Math.cos(a) * r, z = Math.sin(a) * r;
    return [x, (rel ? rel(x, z) : 0) + W.base + W.level, z];
  };
  for (let i = 0; i < W.rim; i++) for (let ring = 0; ring < W.rings; ring++) {
    const a0 = at(i, ring), b0 = at(i + 1, ring), a1 = at(i, ring + 1), b1 = at(i + 1, ring + 1);
    pos.push(...a0, ...b1, ...a1);
    if (ring) pos.push(...a0, ...b0, ...b1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));   // ผิวน้ำเรียบ : normal ตั้งตรงทุกจุด (ไม่ให้แสงจับเหลี่ยมของผิวขรุขระ)
  return g;
}

/** ฟ่อนข้าว : มัดฟางทรงกระบอกสอบ คาดเชือกกลาง รวงทองบานที่ยอด · สีต่อ vertex ตามความสูง */
function sheafGeometry() {
  const [r, h] = PADDY_VIEW.sheaf.size, [base, rope, head] = PADDY_VIEW.sheaf.color.map((c) => new Color(c));
  const prof = [[0, 0], [r, 0], [r * 0.6, h * 0.42], [r * 0.62, h * 0.5], [r * 1.1, h * 0.7], [r * 0.85, h * 0.88], [0, h]].map(([x, y]) => new Vector2(x, y));
  const g = new LatheGeometry(prof, 7).toNonIndexed(), p = g.getAttribute('position'), col = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h, c = y < 0.4 ? base : y < 0.52 ? rope : head; col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

let paddyShared = null;
const paddyParts = () => (paddyShared ??= {
  water: new MeshStandardMaterial({ color: PADDY_VIEW.water.color, roughness: 0.12, metalness: 0.15, transparent: true, opacity: PADDY_VIEW.water.opacity, depthWrite: false }),
  still: new MeshStandardMaterial({ flatShading: true, roughness: 0.9, vertexColors: true }),
  soil: new MeshStandardMaterial({ color: PADDY_VIEW.bed.soil, flatShading: true, roughness: 1 }),
  sheaf: sheafGeometry(), box: new BoxGeometry(1, 1, 1),
});

/** จุดกล้าในแปลงกล้า (พิกัดสัมพัทธ์) : กริดถี่เหลื่อม hash */
function bedSpots(phase) {
  const B = PADDY_VIEW.bed, out = [], c = Math.cos(phase), s = Math.sin(phase), nu = Math.floor(B.size[0] / B.gap), nv = Math.floor(B.size[1] / B.gap);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = B.at[0] + (i / nu - 0.5) * B.size[0] + (tileHash(i, j, 61) - 0.5) * B.gap * 0.6, v = B.at[1] + (j / nv - 0.5) * B.size[1] + (tileHash(j, i, 67) - 0.5) * B.gap * 0.6;
    out.push({ x: u * c - v * s, z: u * s + v * c, rot: tileHash(i, j, 71) * TWO_PI, s: 0.8 + 0.4 * tileHash(i, j, 73) });
  }
  return out;
}
const local = (u, v, phase) => [u * Math.cos(phase) - v * Math.sin(phase), u * Math.sin(phase) + v * Math.cos(phase)];

/** วาง instance n ตัวแรกของ list ({ x, z, y?, rot, s }) บนพื้น · scale = ขนาดคูณ · color = สีเดียวทั้งชุด (null = ไม่ตั้ง) · tilt[i] = เอน */
function placeAll(mesh, list, n, pose, rel, scale, color, tilt = null) {
  const T = fieldParts().tmp;
  for (let i = 0; i < n; i++) {
    const c = list[i];
    T.position.set(pose.x + c.x, pose.y + (rel ? rel(c.x, c.z) : 0) + (c.y || 0), pose.z + c.z);
    T.rotation.set(tilt ? tilt[i] : 0, c.rot, 0);
    T.scale.setScalar(c.s * scale);
    T.updateMatrix();
    mesh.setMatrixAt(i, T.matrix);
    if (color) mesh.setColorAt(i, color);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** ฟ่อนบนคันนาด้าน +v เรียงไล่ไปตามขอบ */
function sheafList(phase, n) {
  const S = PADDY_VIEW.sheaf, out = [];
  for (let i = 0; i < n; i++) {
    const a = phase + Math.PI / 2 + S.from + i * S.step, r = fieldEdge(a, phase) * S.ring;
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: S.lift, rot: tileHash(i, 3, 79) * TWO_PI, s: 0.9 + 0.2 * tileHash(i, 5, 83) });
  }
  return out;
}

/** ส่วนของนาดำที่ไม่ใช่กอข้าว : น้ำ แปลงกล้า (ดิน + กล้า) ฟ่อนข้าว · สร้างตอนเห็นครั้งแรก · วางใหม่เมื่อกุญแจเปลี่ยน */
function createPaddyExtras(scene) {
  const X = paddyParts(), st = { key: '', at: '', water: null, bed: null, soil: null, sheaves: null, bedList: null };
  function build(pose, phase, rel) {
    const B = PADDY_VIEW.bed, [bx, bz] = local(B.at[0], B.at[1], phase);
    st.water = new Mesh(waterGeometry(phase, rel), X.water.clone());   // วัสดุต่อแปลง : ความทึบตามน้ำของนานี้
    st.water.receiveShadow = true;
    st.bedList = bedSpots(phase);
    st.bed = new InstancedMesh(plantGeo('paddy'), fieldParts().mat, st.bedList.length);
    st.sheaves = new InstancedMesh(X.sheaf, X.still, PADDY_VIEW.sheaf.max);
    st.soil = new Mesh(X.box, X.soil);
    st.soil.scale.set(B.size[0] + B.gap, B.lift * 2, B.size[1] + B.gap);
    st.soil.rotation.y = -phase;
    st.soil.position.set(pose.x + bx, pose.y + (rel ? rel(bx, bz) : 0) + PADDY_VIEW.water.base, pose.z + bz);
    st.soil.receiveShadow = true;
    for (const m of [st.bed, st.sheaves]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true; }
    scene.add(st.water, st.bed, st.sheaves, st.soil);
  }
  return {
    update(pose, phase, rel, crop, paddy) {
      const at = `${pose.x}|${pose.y}|${pose.z}`;
      if (at !== st.at) { this.dispose(); st.at = at; build(pose, phase, rel); }
      const W = PADDY_VIEW.water, B = PADDY_VIEW.bed, wet = wetOf(paddy, crop), share = bedShare(paddy);
      const k = `${Math.round(wet * LEVEL_STEP)}|${Math.round(share * LEVEL_STEP)}|${Math.round(paddy.seedling * SEEDLING_STEP)}|${paddy.sheaves}`;
      if (k === st.key) return;
      st.key = k;
      st.water.position.set(pose.x, pose.y, pose.z);
      st.water.material.opacity = W.opacity * wet;
      st.water.visible = wet > W.min;
      placeAll(st.bed, st.bedList, Math.round(st.bedList.length * share), { x: pose.x, y: pose.y + W.base + B.lift, z: pose.z }, rel, B.scale[0] + (B.scale[1] - B.scale[0]) * paddy.seedling, fieldParts().col.set(B.young));
      st.soil.visible = !!paddy.step && paddy.step !== PADDY_STEP.plant;
      const sh = sheafList(phase, Math.min(paddy.sheaves, PADDY_VIEW.sheaf.max));
      placeAll(st.sheaves, sh, sh.length, pose, rel, 1, null, sh.map((c, i) => (tileHash(i, 7, 89) - 0.5) * PADDY_VIEW.sheaf.lean));
    },
    dispose() {
      for (const m of [st.water, st.bed, st.sheaves, st.soil]) if (m) scene.remove(m);
      if (st.water) { st.water.geometry.dispose(); st.water.material.dispose(); }
      for (const m of [st.bed, st.sheaves]) if (m) m.dispose();
      Object.assign(st, { key: '', at: '', water: null, bed: null, sheaves: null, soil: null });
    },
  };
}

/** ที่ยืนของชาวไร่ในนา (หน่วยโลก · face = ทิศหน้าแบบ rig3d) : ปักดำ = ด้าน −u ของกอถัดไป หันหน้า +u (เดินถอยหลัง) · เกี่ยว = ด้าน −u ของกอถัดไปที่จะเกี่ยว หันหน้า +u (เดินหน้าเข้ากอ)
 *  ตกกล้า/ถอนกล้า = ข้างแปลงกล้า เลื่อนตามงาน · ทำเทือก = เดินกลับไปมาเป็นแนวทั่วนา · งานอื่น = null (ยืนรอบนาตามปกติ) */
function fieldWorkSpot(st, task) {
  if (!st.pose) return null;
  const V = PADDY_VIEW.stand, p = st.pose;
  const at = (u, v, fu, fv) => { const [x, z] = local(u, v, st.phase), [fx, fz] = local(fu, fv, st.phase); return { x: p.x + x, z: p.z + z, face: Math.atan2(fx, fz) }; };
  if ((task === FARM_TASK.plant || task === FARM_TASK.harvest) && st.list && st.list.length) {
    const q = st.list[task === FARM_TASK.plant ? Math.min(st.n, st.list.length - 1) : Math.max(0, st.n - 1)];
    return at(q.u - V.back, q.v, 1, 0);
  }
  if (!st.paddy) return null;
  const B = PADDY_VIEW.bed, d = st.paddy.done;
  if (task === FARM_TASK.seedbed || task === FARM_TASK.pull) return at(B.at[0] + (d - 0.5) * B.size[0], B.at[1] - B.size[1] / 2 - V.side, 0, 1);
  if (task !== FARM_TASK.puddle) return null;
  const [A, Bv] = FIELD_GROUND.axes, n = V.passes, lane = Math.min(n - 1, Math.floor(d * n)), f = d * n - lane, dir = lane & 1 ? -1 : 1;
  return at(dir * (f * 2 - 1) * A * V.sweep[0], ((lane / (n - 1)) * 2 - 1) * Bv * V.sweep[1], dir, 0);
}

/** ทิ้งเฉพาะ instance ของแปลง ส่วน geometry และวัสดุใช้ร่วมกับแปลงอื่น */
function clearPlants(st, scene) {
  if (st.mesh) { scene.remove(st.mesh); st.mesh.dispose(); }
  st.mesh = null;
  st.spots = null;
  st.key = '';
}

/** พืช n กอแรกของรายการ (ปลูก/ยังไม่เกี่ยว) · นาที่มีตอซังวาดกอที่เกี่ยวแล้วเป็นตอสั้นสีฟาง */
function drawPlants(st, scene, pose, sow, crop, rel, kind) {
  if (st.kind !== kind) {
    clearPlants(st, scene);
    st.kind = kind;
  }
  const F = fieldParts(), P = FIELD_PLANT[kind] || FIELD_PLANT.wheat, ripe = crop === RIPE_CROP, g = !sow ? 0 : ripe ? 1 : sow.grow, have = sow ? sow.spots.length : 0;
  st.spots ??= plantSpots(P, st.phase);
  st.list = ripe ? st.spots.reap : st.spots.sow;
  st.n = Math.round(st.list.length * Math.min(1, have / FARM_SOW.spots));
  const k = `${pose.x}|${pose.y}|${pose.z}|${have}|${Math.round(g * GROW_STEP)}|${kind}|${ripe ? 1 : 0}`;
  if (k === st.key) return;
  st.key = k;
  const geo = plantGeo(kind);
  if (!st.mesh) {
    st.mesh = new InstancedMesh(geo, F.mat, st.spots.sow.length);
    st.mesh.frustumCulled = false;
    st.mesh.receiveShadow = true;
    scene.add(st.mesh);
  } else st.mesh.geometry = geo;
  const stub = ripe && P.stubble && st.n < st.list.length ? P.stubble : null, grow = P.minScale + (1 - P.minScale) * g, total = stub ? st.list.length : st.n;
  F.base.set(P.young).lerp(F.col.set(P.gold), g ** P.colorCurve);
  for (let i = 0; i < total; i++) {
    const c = st.list[i], cut = i >= st.n;
    F.tmp.position.set(pose.x + c.x, pose.y + (rel ? rel(c.x, c.z) : 0), pose.z + c.z);
    F.tmp.rotation.set(0, c.rot, 0);
    F.tmp.scale.setScalar(c.s * (cut ? stub.scale : grow));
    F.tmp.updateMatrix();
    st.mesh.setMatrixAt(i, F.tmp.matrix);
    st.mesh.setColorAt(i, cut ? F.col.set(stub.color) : F.col.copy(F.base).multiplyScalar(1 + c.j * P.jitter * 2));
  }
  st.mesh.count = total;
  st.mesh.instanceMatrix.needsUpdate = true;
  if (st.mesh.instanceColor) st.mesh.instanceColor.needsUpdate = true;
}

/** นาของ site หนึ่ง : update(pose, sow, crop, id, rel, kind, paddy) วางกอใหม่เมื่อกุญแจเปลี่ยน (จำนวนกอตามสัดส่วนที่ปลูก/ยังไม่เกี่ยว)
 *  นาดำ (paddy = snapshot site.paddy) วาดน้ำ แปลงกล้า ฟ่อนข้าวเพิ่ม · workSpot(task) = ที่ยืนของชาวไร่ที่ทำงาน task (rig3d · null = ยืนตามปกติ) · คืน { update, workSpot, dispose } */
export function createSowField(scene) {
  const st = { kind: null, key: '', spots: null, mesh: null, pose: null, phase: 0, list: null, n: 0, paddy: null, extras: null };
  return {
    update(pose, sow, crop, id, rel, kind = 'wheat', paddy = null) {
      st.pose = pose;
      st.phase = fieldPhase(id);
      st.paddy = paddy;
      if (paddy) (st.extras ??= createPaddyExtras(scene)).update(pose, st.phase, rel, crop, paddy);
      else if (st.extras) { st.extras.dispose(); st.extras = null; }
      drawPlants(st, scene, pose, sow, crop, rel, kind);
    },
    workSpot: (task) => fieldWorkSpot(st, task),
    dispose() { clearPlants(st, scene); st.extras?.dispose(); },
  };
}


// ====================== แปลงไถ : พื้นที่เพาะปลูกของโลกหลังล่ม ======================
// ที่ดินขอบเบี้ยวตามช่อง ต่อกับแปลงข้าง ๆ เป็นผืนเดียว · ร่องไถยาวต่อเนื่องข้ามช่อง (พิกัดโลก) · ทุกอย่างไล่ตามลำดับเดินของชาวไร่ (ไป-กลับทีละร่อง) จาก snapshot site.plot
/** corner/mid = ระยะมุมและกลางขอบด้านที่ไม่ต่อกับแปลงอื่น (สัดส่วนของช่อง) · bend = มุมเบี้ยว · chip = ความยาวช่วงขอบ · rough = ขอบขรุขระ · verge = ชายหญ้า [กว้าง, สี]
 *  row = ระยะร่อง · seg = ความยาวก้อนดิน · inset = หัวแปลงเว้นก่อนถึงขอบ · wild/bare = สีพื้นที่ยังไม่ไถ/เคยไถ · wornY = ความสูงร่องเก่า
 *  kinds : step ระยะต้น · ridge สูงสัน · soil [ท้องร่อง, ข้างสัน, ยอดสัน] · water ระดับน้ำในร่อง · weeds กอหญ้ารกก่อนไถครั้งแรก · edge กอหญ้าริมแปลง */
const PLOT = Object.freeze({
  corner: [0.8, 0.98], mid: [0.8, 1], bend: 0.16, chip: 0.14, rough: 0.035, verge: [0.09, '#7C9444'], salt: 97, turf: 0.018,
  row: 0.2, lean: 0.4, seg: 0.1, inset: 0.05, wild: '#8C8F4C', bare: '#8A6B48', wornY: 0.55,
  kinds: Object.freeze({
    tubers: Object.freeze({ step: 0.2, ridge: 0.075, soil: ['#4A3020', '#7A5434', '#A57A4C'] }),
    taro: Object.freeze({ step: 0.28, ridge: 0.055, soil: ['#332A22', '#54422F', '#78603F'], water: 0.032 }),
    beans: Object.freeze({ step: 0.2, ridge: 0.05, soil: ['#523823', '#83603A', '#B08A58'] }),
  }),
  weeds: Object.freeze({ gap: 0.17, size: [0.02, 0.13], color: ['#8FB04A', '#A9B858', '#C9BC6C'] }), edge: 0.13,
  fresh: '#A8988C', size: [0.86, 1.16], tint: 0.1, stages: [0.05, 0.3, 0.62, 1], stand: { plough: 0.3, sow: 0.1, tend: 0.16, harvest: 0.2 },
});
const PLOT_TASK = Object.freeze({ plough: 'plough', sow: 'sow', tend: 'tend', harvest: 'harvest' });
const PLOT_STAND = Object.freeze({ farm_plough: PLOT.stand.plough, farm_sow: PLOT.stand.sow, farm_tend: PLOT.stand.tend, farm_dig: PLOT.stand.harvest, farm_lift: PLOT.stand.harvest, farm_pick: PLOT.stand.harvest });
const cropStage = (kind, n) => `crop_${kind}_${n}`, REMAINS = 5, RIPE_STAGE = 4, HEX_CORNER = (i) => ((60 * i - 30) * Math.PI) / 180;
const between = ([lo, hi], k) => lo + (hi - lo) * k;

/** เส้นรอบแปลง (พิกัดจากกลางช่อง) : ด้านที่ต่อกับแปลงอื่น (joins) = ขอบช่องพอดี · ด้านเปิด = มุมและขอบเบี้ยวไม่เท่ากัน · คืน [{ x, z, open }] (open = ช่วงถัดไปเป็นขอบเปิด) */
function plotOutline(tile, joins) {
  const out = [], joined = (e) => !!(joins & (1 << ((e + 6) % 6))), h = (a, b) => tileHash(tile, a, PLOT.salt + b);
  const key = [];
  for (let i = 0; i < 6; i++) {
    const fixed = joined(i) || joined(i - 1), a = HEX_CORNER(i) + (fixed ? 0 : (h(i, 1) - 0.5) * 2 * PLOT.bend), r = fixed ? 1 : between(PLOT.corner, h(i, 2));
    key.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, open: !joined(i) });
    if (joined(i)) continue;
    const m = HEX_CORNER(i) + Math.PI / 6 + (h(i, 3) - 0.5) * 2 * PLOT.bend, q = Math.cos(Math.PI / 6) * between(PLOT.mid, h(i, 4));
    key.push({ x: Math.cos(m) * q, z: Math.sin(m) * q, open: true });
  }
  key.forEach((p, i) => {
    const n = key[(i + 1) % key.length], len = Math.hypot(n.x - p.x, n.z - p.z), cuts = p.open ? Math.max(1, Math.round(len / PLOT.chip)) : 1;
    for (let k = 0; k < cuts; k++) {
      const f = k / cuts, j = k ? 1 + (h(i * 8 + k, 5) - 0.5) * 2 * PLOT.rough : 1;
      out.push({ x: (p.x + (n.x - p.x) * f) * j, z: (p.z + (n.z - p.z) * f) * j, open: p.open });
    }
  });
  return out;
}

/** กอหญ้าใบแหลม 3 ใบ */
function tuft(pos, col, x, y, z, seed) {
  const [w, h] = PLOT.weeds.size, c = new Color(PLOT.weeds.color[Math.floor(tileHash(seed, 1, 3) * 3)]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TWO_PI + seed, tall = h * (0.6 + 0.7 * tileHash(seed, i, 9)), dx = Math.cos(a), dz = Math.sin(a);
    pos.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w, x + dx * tall * 0.45, y + tall, z + dz * tall * 0.45);
    col.push(c.r * 0.8, c.g * 0.8, c.b * 0.8, c.r * 0.8, c.g * 0.8, c.b * 0.8, c.r, c.g, c.b);
  }
}

/** ผืนดินของแปลง : พื้นที่ยังไม่ไถ (หญ้ารก หรือดินที่เคยไถ) + ชายหญ้าและกอหญ้าริมขอบเปิด · rel(x, z) = ความสูงพื้นเทียบจุดวาง */
export function plotGround(site, rel, look = PLOT) {
  const pos = [], col = [], rim = plotOutline(site.tile, site.plot.joins), base = new Color(site.plot.worn || site.plot.tilled ? PLOT.bare : look.wild), verge = new Color(look.verge[1]), c = new Color();
  const y = (x, z, up) => (rel ? rel(x, z) : 0) + up, put = (x, z, up, k, mix) => { pos.push(x, y(x, z, up), z); c.copy(base).lerp(verge, mix).multiplyScalar(k); col.push(c.r, c.g, c.b); };
  rim.forEach((p, i) => {
    const n = rim[(i + 1) % rim.length], shade = 0.97 + 0.06 * tileHash(site.tile, i, 11), halfP = [p.x / 2, p.z / 2], halfN = [n.x / 2, n.z / 2], T = PLOT.turf;
    put(0, 0, T, 1, 0); put(...halfN, T, shade, 0); put(...halfP, T, shade, 0);
    put(...halfP, T, shade, 0); put(n.x, n.z, T, shade, 0); put(p.x, p.z, T, shade, 0);
    put(...halfP, T, shade, 0); put(...halfN, T, shade, 0); put(n.x, n.z, T, shade, 0);
    if (!p.open) return;
    const k = 1 + look.verge[0], o = (q) => [q.x * k, q.z * k];
    put(p.x, p.z, T, 1, 0.6); put(...o(n), 0.003, 1, 1); put(...o(p), 0.003, 1, 1);
    put(p.x, p.z, T, 1, 0.6); put(n.x, n.z, T, 1, 0.6); put(...o(n), 0.003, 1, 1);
    const f = tileHash(site.tile, i, 21), x = (p.x + (n.x - p.x) * f) * 1.03, z = (p.z + (n.z - p.z) * f) * 1.03;
    if (f < 0.8) tuft(pos, col, x, y(x, z, 0.003), z, site.tile * 31 + i);
  });
  return fieldMeshGeometry(pos, col);
}

/** เส้นขวาง v ตัดแปลงจาก u ไหนถึงไหน (เว้นหัวแปลงที่ขอบเปิด) · ไม่ตัด = null */
function rowSpan(pts, v) {
  const cuts = [];
  pts.forEach((p, k) => {
    const n = pts[(k + 1) % pts.length];
    if ((p.v <= v) !== (n.v <= v)) cuts.push({ u: p.u + ((v - p.v) / (n.v - p.v)) * (n.u - p.u), gap: p.open ? PLOT.inset : 0 });
  });
  if (cuts.length < 2) return null;
  cuts.sort((a, b) => a.u - b.u);
  const a = cuts[0], b = cuts[cuts.length - 1];
  return { u0: a.u + a.gap, u1: b.u - b.gap, open0: a.gap > 0, open1: b.gap > 0 };
}

/** ร่องของแปลง เรียงตามทางเดินไป-กลับ : [{ v (แนวขวาง · พิกัดโลก), u0 → u1 (ทิศเดิน · พิกัดโลก) }] · frame = { c, s, u, v } ของจุดวาง */
function plotLanes(rim, frame) {
  const pts = rim.map((p) => ({ u: p.x * frame.c + p.z * frame.s + frame.u, v: -p.x * frame.s + p.z * frame.c + frame.v, open: p.open })), lanes = [];
  const vs = pts.map((p) => p.v), lo = Math.ceil(Math.min(...vs) / PLOT.row), hi = Math.floor(Math.max(...vs) / PLOT.row);
  for (let i = lo; i <= hi; i++) {
    const v = i * PLOT.row, mid = rowSpan(pts, v);
    if (!mid) continue;
    const near = [-PLOT.lean, PLOT.lean].map((d) => rowSpan(pts, v + d * PLOT.row)).filter(Boolean);
    const ends = [mid.open0 ? Math.max(mid.u0, ...near.map((q) => q.u0)) : mid.u0, mid.open1 ? Math.min(mid.u1, ...near.map((q) => q.u1)) : mid.u1];   // ขอบเปิด : สั้นตามขอบที่เฉียงเข้ามาที่สุด หัวร่องไม่ล้นออกนอกแปลง · ขอบที่ต่อกัน : ชนขอบช่องพอดี
    if (ends[1] - ends[0] < PLOT.seg * 2) continue;
    lanes.push(i & 1 ? { v, u0: ends[1], u1: ends[0] } : { v, u0: ends[0], u1: ends[1] });
  }
  return lanes;
}

const RIDGE_AT = Object.freeze([[-0.5, 0, 0], [-0.24, 0.72, 1], [0.04, 1, 2], [0.3, 0.6, 1], [0.5, 0, 0]]);   // หน้าตัดสันดิน [ขวางร่อง, สูง, สี]
/** สันดินทุกก้อนตามลำดับไถ (geometry เดียว · เปิดให้เห็นทีละก้อนด้วย drawRange) · คืน { geo, per (จุดต่อก้อน), n } */
function ridgeGeometry(lanes, K, frame, rel) {
  const pos = [], col = [], soil = K.soil.map((c) => new Color(c)), at = plotPoint(frame);
  const ring = (lane, u, end) => RIDGE_AT.map(([w, h, c]) => {
    const a = Math.round(u * 40), b = Math.round(lane.v * 40), n = tileHash(a, b + c, 5), lift = end ? 0 : K.ridge * h * (0.78 + 0.44 * n), [x, z] = at(u, lane.v + w * PLOT.row + (c ? (n - 0.5) * 0.03 : 0));
    return { p: [x, (rel ? rel(x, z) : 0) + PLOT.turf + 0.004 + lift, z], c: soil[c].clone().multiplyScalar(0.86 + 0.28 * tileHash(b, a + c, 6)) };
  });
  let n = 0;
  for (const lane of lanes) {
    const len = lane.u1 - lane.u0, cuts = Math.max(2, Math.round(Math.abs(len) / PLOT.seg)), flip = len < 0;
    for (let k = 0; k < cuts; k++, n++) {
      const A = ring(lane, lane.u0 + (len * k) / cuts, k === 0), B = ring(lane, lane.u0 + (len * (k + 1)) / cuts, k === cuts - 1);
      for (let i = 0; i + 1 < A.length; i++) {
        for (const q of flip ? [A[i], B[i], A[i + 1], A[i + 1], B[i], B[i + 1]] : [A[i], A[i + 1], B[i], A[i + 1], B[i + 1], B[i]]) { pos.push(...q.p); col.push(q.c.r, q.c.g, q.c.b); }
      }
    }
  }
  return { geo: fieldMeshGeometry(pos, col), per: (RIDGE_AT.length - 1) * 6, n };
}
/** พิกัดร่อง (โลก) → พิกัดจากจุดวาง */
const plotPoint = (f) => (u, v) => { const du = u - f.u, dv = v - f.v; return [du * f.c - dv * f.s, du * f.s + dv * f.c]; };

/** จุดตามทางเดินทั้งแปลง ห่างกัน step (ตำแหน่งยึดพิกัดโลก) : ใช้ทั้งต้นพืชและกอหญ้ารก */
function laneSpots(lanes, frame, step, slack) {
  const at = plotPoint(frame), out = [];
  for (const L of lanes) {
    const dir = Math.sign(L.u1 - L.u0), n = Math.floor((Math.abs(L.u1 - L.u0) - slack) / step);
    for (let k = 0; k <= n; k++) {
      const u = L.u0 + dir * (slack / 2 + k * step), h = tileHash(Math.round(u * 50), Math.round(L.v * 50), 13), [x, z] = at(u + (h - 0.5) * step * 0.25, L.v);
      out.push({ x, z, rot: -Math.atan2(frame.s, frame.c) + (h < 0.5 ? Math.PI : 0) + (h - 0.5) * 0.5, s: between(PLOT.size, h), j: h - 0.5 });
    }
  }
  return out;
}

let plotShared = null;
/** วัสดุดินไถ : fresh = ดินเพิ่งพลิก (ชื้น เข้ม) · dry = ดินที่แห้งแล้วและร่องเก่า · weather3d แปะ shader ฤดู */
export const soilMaterials = () => (plotShared ??= { fresh: new MeshStandardMaterial({ color: PLOT.fresh, flatShading: true, roughness: 1, vertexColors: true }), dry: new MeshStandardMaterial({ flatShading: true, roughness: 1, vertexColors: true }), geo: {} });
function cropGeo(models, kind, n) {
  const name = cropStage(kind, n), part = models?.[name]?.parts.plant;
  return part ? (soilMaterials().geo[name] ??= fieldMeshGeometry(part.pos, part.col)) : null;
}

/** ผิวน้ำในร่อง (เผือก) : พัดจากกลางแปลงถึงขอบ */
function plotWater(rim, level, rel) {
  const pos = [], put = (x, z) => pos.push(x, (rel ? rel(x, z) : 0) + PLOT.turf + level, z);
  rim.forEach((p, i) => { const n = rim[(i + 1) % rim.length], k = 0.95; put(0, 0); put(n.x * (n.open ? k : 1), n.z * (n.open ? k : 1)); put(p.x * (p.open ? k : 1), p.z * (p.open ? k : 1)); });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** ระยะของต้นที่ปลูกแล้ว 0..4 ตามที่โตไป */
const stageOf = (plot) => (plot.ripe ? RIPE_STAGE : PLOT.stages.findIndex((to) => plot.grow < to));

/** แปลงไถของ site หนึ่ง : update(pose, site, models, rel) · workSpot(task) = ที่ยืนตามทางเดินในแปลง · spray = จุดที่ดิน/เมล็ดกำลังร่วงตอนนี้ (world3d ไม่ต้องรู้) */
export function createPlot(scene) {
  const st = { key: '', shape: '', parts: [], lanes: [], len: 0, plot: null, frame: null, pose: null, kind: '' };
  const add = (mesh) => { mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.position.set(st.pose.x, st.pose.y, st.pose.z); scene.add(mesh); st.parts.push(mesh); return mesh; };
  const crowd = (n) => { const m = add(new InstancedMesh(soilMaterials().blank ??= new BufferGeometry(), fieldParts().mat, Math.max(1, n))); m.castShadow = true; m.count = 0; return m; };

  function clear() {
    for (const m of st.parts) { scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
    if (st.water) st.water.material.dispose();
    Object.assign(st, { parts: [], key: '', water: null, spray: null });
  }
  function build(site, rel) {
    const a = tileHash(site.plot.lay, 3, PLOT.salt) * Math.PI, c = Math.cos(a), s = Math.sin(a), K = PLOT.kinds[site.field], M = soilMaterials();
    st.frame = { c, s, u: st.pose.x * c + st.pose.z * s, v: -st.pose.x * s + st.pose.z * c };
    const rim = plotOutline(site.tile, site.plot.joins);
    st.lanes = plotLanes(rim, st.frame);
    st.len = st.lanes.reduce((n, L) => n + Math.abs(L.u1 - L.u0), 0);
    const R = st.ridge = ridgeGeometry(st.lanes, K, st.frame, rel), weeds = [[], []];
    st.fresh = add(new Mesh(R.geo, M.fresh));
    st.old = add(new Mesh(R.geo.clone(), M.dry));
    st.old.scale.y = PLOT.wornY;
    laneSpots(st.lanes, st.frame, PLOT.weeds.gap, 0).forEach((q, i) => tuft(...weeds, q.x, (rel ? rel(q.x, q.z) : 0) + PLOT.turf, q.z + q.j * PLOT.row, site.tile * 17 + i));
    st.weeds = add(new Mesh(fieldMeshGeometry(...weeds), M.dry));
    st.spots = laneSpots(st.lanes, st.frame, K.step, K.step).map((q) => ({ ...q, y: PLOT.turf + K.ridge * 0.9 }));
    st.green = crowd(st.spots.length);
    st.left = crowd(st.spots.length);
    if (K.water) { st.water = add(new Mesh(plotWater(rim, K.water, rel), paddyParts().water.clone())); st.water.material.opacity = 0.72; }
  }
  /** วางต้นช่วง [from, to) ของรายการด้วยโมเดลระยะ n */
  function plant(mesh, from, to, kind, n, models, rel) {
    const geo = cropGeo(models, kind, n), T = fieldParts().tmp, tint = fieldParts().col, total = geo ? Math.max(0, to - from) : 0;
    mesh.count = total;
    if (!total) return;
    mesh.geometry = geo;
    for (let i = 0; i < total; i++) {
      const q = st.spots[from + i];
      T.position.set(q.x, q.y + (rel ? rel(q.x, q.z) : 0), q.z);
      T.rotation.set(0, q.rot, 0);
      T.scale.setScalar(q.s);
      T.updateMatrix();
      mesh.setMatrixAt(i, T.matrix);
      mesh.setColorAt(i, tint.setScalar(1 + q.j * PLOT.tint * 2));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  function draw(site, models, rel) {
    const p = st.plot, R = st.ridge, N = st.spots.length, ploughing = p.task === PLOT_TASK.plough, cut = p.tilled ? 1 : ploughing ? p.done : 0, upTo = Math.floor(R.n * cut) * R.per;
    R.geo.setDrawRange(0, upTo);
    st.fresh.material = p.planted && p.grow >= PLOT.stages[0] ? soilMaterials().dry : soilMaterials().fresh;
    st.old.visible = !!p.worn && !p.tilled;
    st.old.geometry.setDrawRange(upTo, Infinity);
    const weeds = st.weeds.geometry, tufts = weeds.attributes.position.count / 9;
    st.weeds.visible = !p.worn && !p.tilled;
    weeds.setDrawRange(Math.floor(tufts * cut) * 9, Infinity);
    if (st.water) st.water.visible = p.tilled && !p.ripe;
    const reaped = p.ripe && p.task === PLOT_TASK.harvest ? Math.floor(N * p.done) : 0, sown = p.planted ? N : p.task === PLOT_TASK.sow ? Math.floor(N * p.done) : 0;
    plant(st.green, reaped, sown, site.field, p.planted ? stageOf(p) : 0, models, rel);
    if (p.worn && !p.tilled) plant(st.left, Math.floor(N * cut), N, p.worn, REMAINS, models, rel);
    else plant(st.left, 0, reaped, site.field, REMAINS, models, rel);
  }
  return {
    update(pose, site, models, rel) {
      const p = st.plot = site.plot, shape = `${site.field}|${p.joins}|${pose.x}|${pose.y}|${pose.z}`, key = `${p.task}|${p.done}|${p.tilled}|${p.worn}|${p.planted}|${p.grow}|${p.ripe}|${models ? 1 : 0}`;
      if (shape !== st.shape) { clear(); st.shape = shape; st.pose = pose; build(site, rel); }
      if (key === st.key) return;
      st.key = key;
      draw(site, models, rel);
    },
    /** ที่ยืน : ตามหลังจุดที่กำลังทำในร่อง หันหน้าไปทางเดิน · งานที่ไม่ใช่ของแปลง = null */
    workSpot(task) {
      const back = PLOT_STAND[task], f = st.frame;
      if (back === undefined || !st.lanes.length) return null;
      let left = Math.min(0.999, st.plot.done) * st.len;
      const L = st.lanes.find((q) => { const n = Math.abs(q.u1 - q.u0); if (left <= n) return true; left -= n; return false; }) || st.lanes[0];
      const dir = Math.sign(L.u1 - L.u0), [x, z] = plotPoint(f)(L.u0 + dir * (left - back), L.v + (task === 'farm_plough' ? 0 : PLOT.row / 2)), fx = dir * f.c, fz = dir * f.s;
      return { x: st.pose.x + x, z: st.pose.z + z, face: Math.atan2(fx, fz) };
    },
    dispose: clear,
  };
}

// ====================== ทางเดิน ======================
export const SEEN = 1;
/** ทางเดิน (snap.wear รายขอบ) : เริ่มเห็นจางๆ ที่ PATH.show (ต่ำกว่า WEAR.faint เพราะช่วงต้นเกมคนน้อย ขอบที่ใช้บ่อยสุดถึงค่านี้ราววันที่ 5–7) · เข้มและกว้างสุดที่ WEAR.packed
 *  ไม่ให้เป็นเส้นหกเหลี่ยม : ทางผ่านจุดแวะของแต่ละช่อง (กลางช่องเยื้องสุ่มคงที่ ±jitter) และโก่งข้าง ±bend · ความกว้างแกว่งตามระยะ (wobble) · ขอบรุ่ยไม่เท่ากัน (fray)
 *  patch = ลานดินโล่งที่ช่องทางแยกคนเดินมาก (ผลรวมความสึกของขอบรอบช่อง ÷ WEAR.packed ถึง from = เริ่มเห็น · full = เต็มขนาด) ขอบเป็นก้อนไม่กลม (lumpy)
 *  alpha/width = [ที่ show, ที่ packed] · วัสดุรับแสงฉาก กลางคืนจึงมืดตามพื้น · ไม่วาดข้ามผา */
const PATH = Object.freeze({ show: 30, color: ['#8C6A44', '#6B4E32'], alpha: [0.34, 0.68], width: [0.2, 0.42], jitter: 0.32, bend: 0.28, wobble: 0.45, fray: 0.6, samples: 12, lift: 0.025,
  patch: { from: 0.6, full: 3, radius: [0.5, 0.95], rim: 16, lumpy: 0.3, alpha: 0.55 } });

const mixN = (pair, f) => pair[0] + (pair[1] - pair[0]) * f;

/** ขอบที่สึกถึงเกณฑ์และเห็นทั้งสองฝั่ง : [{ a, b, f }] (f = 0 ที่ PATH.show · 1 ที่ packed) */
function wornEdges(snap) {
  const { map, vis, wear } = snap, out = [];
  for (const a of map.tiles) {
    for (let e = 0; e < 3; e++) {
      const i = edgeIndex(map, a.idx, e), b = neighbor(map, a, e);
      if (!b || !(wear[i] >= PATH.show) || vis[a.idx] !== SEEN || vis[b.idx] !== SEEN || isCliff(a, b)) continue;
      out.push({ a, b, i, f: Math.min(1, (wear[i] - PATH.show) / (WEAR.packed - PATH.show)) });
    }
  }
  return out;
}

/** จุดแวะของทางในช่อง t : กลางช่องเยื้องคงที่ตาม hash ของช่อง */
const waypoint = (t, tileCenter) => { const [x, z] = tileCenter(t); return [x + (tileHash(t.x, t.y, 21) - 0.5) * 2 * PATH.jitter, z + (tileHash(t.x, t.y, 22) - 0.5) * 2 * PATH.jitter]; };
/** สัญญาณเรียบ 0..1 ตามระยะ u ของขอบ i (ผลรวมไซน์สองความถี่ เฟสจาก hash) */
const wave = (i, u, salt) => 0.5 + 0.3 * Math.sin(u * 7.1 + tileHash(i, salt) * 6.3) + 0.2 * Math.sin(u * 15.7 + tileHash(i, salt + 1) * 6.3);

/** ริบบิ้นหนึ่งเส้น : โค้ง quadratic จากจุดแวะช่อง a ถึงช่อง b · หน้าตัด 5 จุด (ขอบโปร่ง · กลางทึบ · ไหล่รุ่ยตาม fray) · ครึ่งแรกอยู่บนช่อง a ครึ่งหลังบนช่อง b */
function pushRibbon(out, snap, { a, b, i, f }, groundOn, tileCenter) {
  const [ax, az] = waypoint(a, tileCenter), [bx, bz] = waypoint(b, tileCenter), len = Math.hypot(bx - ax, bz - az) || 1;
  const off = (tileHash(i, 7) - 0.5) * 2 * PATH.bend, kx = (ax + bx) / 2 - ((bz - az) / len) * off, kz = (az + bz) / 2 + ((bx - ax) / len) * off;
  const w0 = mixN(PATH.width, f) / 2, al = mixN(PATH.alpha, f), c = new Color(PATH.color[0]).lerp(new Color(PATH.color[1]), f);
  const row = (u) => {
    const m = 1 - u, x = m * m * ax + 2 * m * u * kx + u * u * bx, z = m * m * az + 2 * m * u * kz + u * u * bz;
    const tx = m * (kx - ax) + u * (bx - kx), tz = m * (kz - az) + u * (bz - kz), tl = Math.hypot(tx, tz) || 1, on = u < 0.5 ? a : b;
    const hw = w0 * (1 - PATH.wobble / 2 + PATH.wobble * wave(i, u, 31)), shoulder = al * (1 - PATH.fray * wave(i, u, 41));
    return [[-1, 0], [-0.5, shoulder], [0, al], [0.5, al * (1 - PATH.fray * wave(i, u, 51))], [1, 0]].map(([k, alpha]) => {
      const px = x - (tz / tl) * hw * k, pz = z + (tx / tl) * hw * k;
      return [px, groundOn(snap, on, px, pz).y + PATH.lift, pz, alpha];
    });
  };

  let prev = row(0);
  for (let s = 1; s <= PATH.samples; s++) {
    const cur = row(s / PATH.samples);
    for (let k = 0; k < 4; k++) for (const v of [prev[k], cur[k], prev[k + 1], prev[k + 1], cur[k], cur[k + 1]]) { out.pos.push(v[0], v[1], v[2]); out.col.push(c.r, c.g, c.b, v[3]); }
    prev = cur;
  }
}

/** ลานดินที่ทางแยก : ช่องที่ผลรวมความสึกของ 6 ขอบ ÷ WEAR.packed (k) ถึง from · [{ t, k, f }] */
export function wornPlazas(snap, from = PATH.patch.from) {
  const { map, vis, wear } = snap, P = PATH.patch, out = [];
  for (const t of map.tiles) {
    if (vis[t.idx] !== SEEN) continue;
    let sum = 0;
    for (let e = 0; e < 6; e++) { const i = edgeIndex(map, t.idx, e); if (i >= 0) sum += wear[i]; }
    const k = sum / WEAR.packed;
    if (k >= from) out.push({ t, k, f: Math.min(1, Math.max(0, (k - P.from) / (P.full - P.from))) });
  }
  return out;
}

/** ลานดินหนึ่งช่อง : พัดรอบจุดแวะ ขอบเป็นก้อน (รัศมีแกว่งตาม hash) โปร่งที่ขอบ */
function pushPlaza(out, snap, { t, f }, groundOn, tileCenter) {
  const P = PATH.patch, [cx, cz] = waypoint(t, tileCenter), r = mixN(P.radius, f), al = P.alpha * (0.5 + 0.5 * f), c = new Color(PATH.color[0]).lerp(new Color(PATH.color[1]), f);
  const at = (x, z, a) => [x, groundOn(snap, t, x, z).y + PATH.lift, z, a];
  const rim = Array.from({ length: P.rim }, (_, k) => {
    const ang = (k / P.rim) * Math.PI * 2, rr = r * (1 - P.lumpy / 2 + P.lumpy * wave(t.idx, k / P.rim, 61));
    return [at(cx + Math.cos(ang) * rr * 0.55, cz + Math.sin(ang) * rr * 0.55, al), at(cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr, 0)];
  });
  const mid = at(cx, cz, al);
  for (let k = 0; k < P.rim; k++) {
    const [ia, oa] = rim[k], [ib, ob] = rim[(k + 1) % P.rim];
    for (const v of [mid, ia, ib, ia, oa, ib, ib, oa, ob]) { out.pos.push(v[0], v[1], v[2]); out.col.push(c.r, c.g, c.b, v[3]); }
  }
}

/** geometry ของทางทั้งแผนที่ (ไม่มีทาง = null) */
export function pathGeometry(snap, groundOn, tileCenter) {
  const edges = wornEdges(snap), plazas = wornPlazas(snap);
  if (!edges.length && !plazas.length) return null;
  const out = { pos: [], col: [] };
  edges.forEach((e) => pushRibbon(out, snap, e, groundOn, tileCenter));
  plazas.forEach((p) => pushPlaza(out, snap, p, groundOn, tileCenter));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out.pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(out.col, 4));
  return g;
}
