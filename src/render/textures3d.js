// textures3d.js — เทกเจอร์พื้น 3D สร้างด้วยโค้ดล้วน (กำหนดผลได้ · ไม่มีไฟล์ภาพ · ไม่ใช้ Math.random) + วัสดุพื้นที่อ่านเทกเจอร์จาก atlas
// atlas 4×4 ช่อง ช่องละ 96 px ครอบ 6 หน่วยโลก (16 px ต่อหน่วย) · NearestFilter ไม่มี mipmap · shader วนซ้ำ (fract) ตามพิกัดโลก
// ฝาบนสลับ 4 ท่า (กลับแกน x/y ไม่หมุน เพราะหมุนแล้วขอบไม่ต่อ) ตาม hash ของแผ่นที่วน · ลายเม็ดเล็กในเทกเจอร์ · หย่อมโทนใหญ่คำนวณใน shader จากพิกัดโลก (ไม่วนซ้ำ)
// ผนังกลับแนวนอนอย่างเดียว (ชั้นดินต้องนอน) · น้ำเลื่อนทีละเท็กเซล
import { CircleGeometry, Color, DataTexture, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, Quaternion, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector3 } from '../../vendor/three.module.js';
import { S3 } from '../sim/map.js';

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
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(terrainAlbedo() * vColor.rgb, vFog.rgb, vFog.a);');
  };
  material.customProgramCacheKey = () => 'terrain3d-atlas';
  return { material, setTime: (sec) => { uniforms.uTexTime.value = sec; }, dispose: () => { atlas.dispose(); material.dispose(); } };
}

// ====================== ต้นไม้บังสายตา ======================
/** ส่วนของต้นไม้ที่อยู่ในทรงกระบอกรัศมี radius รอบแนว จุดที่มอง → กล้อง จางแบบตาข่าย (dither · ไม่ต้องเรียงความลึก) · soft = ช่วงขอบที่ค่อย ๆ จาง
 *  near = ระยะจากจุดที่มองที่เริ่มจาง (ต้นที่จุดมองเองไม่จาง) · keep = สัดส่วนพิกเซลที่ยังเหลือตอนจางสุด */
const SIGHT = Object.freeze({ radius: 1.5, soft: 0.6, near: 0.6, keep: 0.18 });
/** แปะ shader ใส่ material (ใช้กับ InstancedMesh ได้) · คืน uniforms { uEye, uFocus } ให้ตั้งทุกเฟรม */
export function addSightFade(material) {
  const u = { uEye: { value: new Vector3() }, uFocus: { value: new Vector3() }, uSight: { value: [SIGHT.radius, SIGHT.soft, SIGHT.near, 1 - SIGHT.keep] } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vSightW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 sightW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  sightW = instanceMatrix * sightW;
  #endif
  vSightW = (modelMatrix * sightW).xyz;`);
    sh.fragmentShader = 'uniform vec3 uEye; uniform vec3 uFocus; uniform float uSight[4]; varying vec3 vSightW;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  vec3 sightD = uEye - uFocus;
  float sightL = length(sightD), sightA = dot(vSightW - uFocus, sightD) / max(sightL, 1e-4);
  float sightR = length(vSightW - uFocus - sightD * clamp(sightA / max(sightL, 1e-4), 0.0, 1.0));
  float sightK = (1.0 - smoothstep(uSight[0] - uSight[1], uSight[0], sightR)) * step(uSight[2], sightA) * uSight[3];
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < sightK) discard;`);
  };
  material.customProgramCacheKey = () => 'sight-fade';
  return u;
}

// ====================== หมอกเช้าในหุบ ======================
/** แผ่นกลมจางวางราบลอยเหนือน้ำ ริมน้ำ หนอง (InstancedMesh เดียว) · ความทึบและสีตามเวลา (เช้ามืดหนาสุด สายจางหาย) ค่อย ๆ เปลี่ยน · ลอยเลื่อนช้า ๆ
 *  keys = [ชั่วโมง, ความทึบ, สี] ไล่ต่อเนื่องระหว่างแถว (วนรอบวัน) · types = ชนิดช่องที่หมอกเกาะ · ease = ความเร็วไล่ตามค่าเป้า (ต่อวินาที) · drift = [ความถี่, ระยะ] */
const MIST = Object.freeze({
  types: ['stream', 'lowland', 'marsh'], count: 140, size: [1.6, 3.2], above: [0.12, 0.55], squash: [0.6, 1.1], seed: 7, jitter: 1.6,
  ease: 0.6, drift: [0.05, 0.35], driftZ: 0.7, renderOrder: 2, alphaRes: 32, segs: 14, minOpacity: 0.01, minutesPerHour: 60, hoursPerDay: 24,
  keys: [
    [0, 0.04, '#1A2130'], [4.5, 0.12, '#3A4258'], [6, 0.22, '#E9D8CC'], [7.5, 0.18, '#EEF2F0'],
    [9.5, 0, '#EEF2F0'], [17.5, 0, '#EEE0D0'], [19.5, 0.06, '#6A5A6A'], [21, 0.04, '#1A2130'],
  ],
});

function lcg(seed) {
  let x = (seed >>> 0) || 1;
  return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** ขอบจางแบบรัศมี (ใช้เป็น alphaMap) */
function radialAlpha(n) {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(i - n / 2 + 0.5, j - n / 2 + 0.5) / (n / 2), a = Math.max(0, 1 - r * r) * 255;
      d.set([a, a, a, 255], (j * n + i) * 4);
    }
  }
  const tex = new DataTexture(d, n, n, RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** ความทึบ/สีของเวลา (นาทีของวัน) จากตาราง keys */
function mistAt(minute) {
  const H = MIST.hoursPerDay, h = (((minute / MIST.minutesPerHour) % H) + H) % H, K = MIST.keys;
  let i = K.length - 1;
  while (i > 0 && K[i][0] > h) i -= 1;
  const a = K[i], b = K[(i + 1) % K.length], span = ((b[0] - a[0] + H) % H) || H, t = ((h - a[0] + H) % H) / span;
  return { op: a[1] + (b[1] - a[1]) * t, color: new Color(a[2]).lerp(new Color(b[2]), t) };
}

/** จุดวางแผ่นหมอก : ช่องที่เห็นเต็มและเป็นชนิด MIST.types · ground(x, z) → y */
function mistSpots(snap, ground) {
  const cells = snap.map.tiles.filter((t) => MIST.types.includes(t.type) && snap.vis[t.idx] === 1), rnd = lcg(MIST.seed + snap.seed * 7), out = [];
  const n = Math.min(MIST.count, cells.length * 2), mix = (r) => r[0] + rnd() * (r[1] - r[0]);
  for (let k = 0; k < n && cells.length; k++) {
    const t = cells[Math.floor(rnd() * cells.length)], x = t.px * S3 + (rnd() - 0.5) * MIST.jitter, z = t.py * S3 + (rnd() - 0.5) * MIST.jitter;
    out.push({ x, y: ground(x, z) + mix(MIST.above), z, size: mix(MIST.size), sq: mix(MIST.squash) });
  }
  return out;
}

/** createMist(scene, snap, ground) → { update(dt, t, minute), dispose() } · สร้างใหม่เมื่อหมอกสงครามเปลี่ยน (ไม่ใช่ทุกเฟรม) */
export function createMist(scene, snap, ground) {
  const spots = mistSpots(snap, ground), geo = new CircleGeometry(1, MIST.segs).rotateX(-Math.PI / 2), alpha = radialAlpha(MIST.alphaRes);
  const mat = new MeshBasicMaterial({ color: '#EEF2F0', transparent: true, opacity: 0, depthWrite: false, alphaMap: alpha, fog: false });
  const mesh = new InstancedMesh(geo, mat, Math.max(1, spots.length)), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), sc = new Vector3();
  spots.forEach((o, i) => mesh.setMatrixAt(i, m.compose(p.set(o.x, o.y, o.z), q, sc.set(o.size, 1, o.size * o.sq))));
  mesh.count = spots.length;
  mesh.frustumCulled = false;
  mesh.renderOrder = MIST.renderOrder;
  scene.add(mesh);
  const st = { op: 0, init: false };
  return {
    update(dt, t, minute) {
      const L = mistAt(minute), k = st.init ? Math.min(1, dt * MIST.ease) : 1;
      st.init = true;
      st.op += (L.op - st.op) * k;
      mat.color.lerp(L.color, k);
      mat.opacity = st.op;
      mesh.visible = st.op > MIST.minOpacity;
      mesh.position.set(Math.sin(t * MIST.drift[0]) * MIST.drift[1], 0, Math.cos(t * MIST.drift[0] * MIST.driftZ) * MIST.drift[1]);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geo.dispose(); alpha.dispose(); mat.dispose(); },
  };
}
