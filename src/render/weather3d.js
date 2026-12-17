// weather3d.js — ฤดูและอากาศของมุมมอง 3D : ฝน หิมะ แล้ง น้ำหลาก น้ำท่วมช่องริมน้ำ (อ่าน snap.clock + snap.weather เท่านั้น · ไม่แตะ sim)
// ท้ายไฟล์ = ไฟ : กองไฟ (เปลว ควัน ประกาย แสง) กับเปลวเล็กของคบเพลิงและไฟริมทาง · ย้ายมาจาก buildings3d.js เมื่อไฟล์นั้นใกล้เพดานบรรทัด
// ค่าฤดูไล่ต่อเนื่องตามวันและนาทีของฤดู (ไม่กระโดดตอนขึ้นฤดูใหม่) → uniform ของ shader พื้น/อาคาร/ต้นไม้ (แปะต่อจาก shader เดิม) · อนุภาคเป็น Points ชุดเดียว คำนวณตำแหน่งใน shader
// ผิวน้ำแม่น้ำเป็นระนาบเดียวยกขึ้นลง (พื้นที่สูงกว่าบังเองจึงได้แนวตลิ่งตามจริง) · น้ำท่วมสร้าง geometry ใหม่เฉพาะเมื่อรายการช่องท่วมเปลี่ยน (วันละครั้ง) แล้วขยับเฉพาะ y ระหว่างน้ำขึ้น/ลง
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, DynamicDrawUsage, Euler, Float32BufferAttribute, Frustum, InstancedBufferAttribute, InstancedBufferGeometry,
  Matrix4, Mesh, MeshStandardMaterial, NormalBlending, PointLight, Points, Quaternion, ShaderMaterial, Vector3,
} from '../../vendor/three.module.js';
import { GAME_META, SEASONS } from '../sim/gameDb.js';
import { S3, TILE_TYPE, neighbor, tileHash } from '../sim/map.js';
import { CAM } from './camera3d.js';
import { mulberry32 } from './rig3d.js';
import { TIER, tileTopY } from './terrain3d.js';
import { CELL, TERRAIN_HOOK, TEX, WIND_HOOK, fieldMaterial, soilMaterials } from './textures3d.js';

// ====================== ค่าคงที่ภาพ (ที่เดียวของไฟล์) ======================
/** ช่องค่าอากาศต่อชนิดอากาศของวัน (จาก snap.weather : rain | snow | drought | calm) : [ค่าต้น, ค่าปลาย, f เริ่ม, f จบ] ไล่แบบ smoothstep · f = สัดส่วนของฤดูที่ผ่านไป 0..1 · ไม่อยู่ในตาราง = 0
 *  wet = พื้นเปียก · puddle = แอ่งน้ำ · snow = หิมะคลุม · dry = หญ้าแห้ง · river = ระดับน้ำ (−1 ลด · +1 หลาก) · rainfall/snowfall/dust = อนุภาค
 *  ลำดับฤดูใน gameDb : calm (ใบไม้ผลิ) → drought → rain → snow · ค่าต้นของฤดูหนึ่ง = ค่าปลายของฤดูก่อน (ข้ามฤดูไม่สะดุด) */
const RAMPS = Object.freeze({
  calm: Object.freeze({ snow: [1, 0, 0, 0.28], snowfall: [1, 0, 0, 0.05] }),
  drought: Object.freeze({ dry: [0, 1, 0, 0.6], river: [0, -1, 0.1, 0.7], dust: [0, 1, 0.25, 0.7] }),
  rain: Object.freeze({ dry: [1, 0, 0, 0.3], river: [-1, 1, 0, 0.35], wet: [0, 1, 0, 0.2], puddle: [0, 1, 0.05, 0.9], rainfall: [0, 1, 0, 0.06], dust: [1, 0, 0, 0.05] }),
  snow: Object.freeze({ river: [1, 0, 0, 0.4], wet: [1, 0, 0, 0.35], puddle: [1, 0, 0, 0.25], snow: [0, 1, 0.04, 0.5], rainfall: [1, 0, 0, 0.04], snowfall: [0, 1, 0.02, 0.1] }),
});
const CHANNELS = Object.freeze(['wet', 'puddle', 'snow', 'dry', 'river', 'rainfall', 'snowfall', 'dust']);
/** ฝน/หิมะแรงเบาเป็นช่วง : ค่าสุ่มคงที่ทุก hours ชั่วโมงเกม (tileHash ของลำดับช่วง) ไล่ต่อเนื่อง · base = แรงต่ำสุด · snowBase = หิมะแกว่งน้อยกว่า */
const GUST = Object.freeze({ base: 0.5, snowBase: 0.7, hours: 2, salt: 3 });
/** พารามิเตอร์ URL ของหน้าตรวจภาพ (มีผลกับภาพเท่านั้น) : ?wx=ชนิด บังคับอากาศ · ?wxday=D วันของฤดู 1..daysPerSeason+1 (ทศนิยมได้ ไม่ใส่ = dayDefault)
 *  wx=flood = ฤดูฝน + ช่องริมน้ำที่ tileHash < floodShare ท่วม · alias = ชื่อที่รับ → ชนิดอากาศ */
const PREVIEW = Object.freeze({
  kind: 'wx', day: 'wxday', dayDefault: 2.5, floodShare: 0.6, salt: 57, flood: 'flood',
  alias: Object.freeze({ calm: 'calm', spring: 'calm', drought: 'drought', dry: 'drought', summer: 'drought', rain: 'rain', flood: 'rain', snow: 'snow', winter: 'snow' }),
});
/** แสง (คูณทับค่าที่ terrain3d ตั้งทุกเฟรม) : overcast = ความครึ้ม (ฝน 1 · หิมะ × snowCloud) · sunCut/hemiCut = แสงหายตอนครึ้มสุด · grey = ลดความสดของสีแสง · bgDim/bgGrey = พื้นหลัง
 *  cool = ตัวคูณสีแดดตามหิมะคลุม · warm = ตัวคูณสีแดด/พื้นหลังตามความแล้ง */
const LIGHT = Object.freeze({ snowCloud: 0.55, sunCut: 0.5, hemiCut: 0.18, grey: 0.6, hemiGrey: 0.35, bgDim: 0.25, bgGrey: 0.55, cool: [0.93, 0.97, 1.06], warm: [1.06, 1.0, 0.86] });
/** พื้น (shader) : wetDark = มืดลงตอนเปียก · wetRough = ความหยาบตอนเปียก · puddleCover = ส่วนของสนามสุ่มที่กลายเป็นแอ่งเมื่อเต็มฤดู · puddleScale = ขนาดแอ่ง (หน่วยโลก) · rim = ขอบโคลนรอบแอ่ง
 *  dryTone = ตัวคูณความสว่างเป็นสีหญ้าแห้ง · dryMix = ผสมสูงสุด · forestDry/marshDry = ป่า/หนองแห้งน้อยกว่า · patch = ขนาดหย่อม (texel) ของหญ้าแห้ง หิมะ น้ำแข็ง
 *  ice = สีน้ำแข็งบนลำธาร · dryWater = น้ำขุ่นเขียวตอนแล้ง · crust = คราบตลิ่งที่โผล่ตอนน้ำลด สูงสุด lowBand หน่วยโลกเหนือผิวน้ำเดิม · cool = ผนังเย็นลงตอนหิมะ
 *  bed = ท้องน้ำที่โผล่ริมตลิ่งตอนน้ำลด (แม่น้ำแคบลง) : reach = ส่วนของระยะกลางช่องน้ำ→ตลิ่งที่แห้งเมื่อแล้งสุด (aTex.z ของ terrain3d) · rag = ขอบหยัก · damp = แถบทรายชื้นชิดน้ำ · patch = ขนาดหย่อม (texel) */
const GROUND = Object.freeze({
  wetDark: 0.3, wetRough: 0.5, puddleCover: 0.36, puddleScale: 1.3, rim: 0.04, puddleRough: 0.1, puddle: '#7891A0', puddleRim: '#4A3A2A', glint: '#D2E2EA',
  dryTone: [1.3, 1.05, 0.45], dryMix: 0.5, forestDry: 0.55, marshDry: 0.45, patch: { dry: 26, snow: 34, ice: 22 },
  ice: '#C3DCE6', iceMix: 0.85, dryWater: [0.78, 0.88, 0.62], crust: '#A8987A', lowBand: 0.22, cool: [0.9, 0.95, 1.08],
  bed: Object.freeze({ reach: 0.55, rag: 0.22, damp: 0.07, patch: 7, color: '#B9A77E', dampColor: '#8A7858', rough: 0.95 }),
});
/** หิมะบนผิวที่หันขึ้นของหลังคา เรือนยอด หิน (normal.y ≥ up · ผิวชันติดน้อยลง steep × (0.75 − normal.y)) · scale = ขนาดหย่อม (texel) · ใบไม้ (เฉพาะวัสดุต้นไม้ : สีที่เขียวกว่าแดง/น้ำเงิน) เหลืองตอนแล้ง leafDry · หม่นตอนหนาว leafWinter
 *  frost = น้ำค้างแข็งบนต้นพืชในนา (ใบตั้งชันหิมะไม่เกาะ) : ผสมสี frostColor สูงสุด frost เป็นหย่อม frostScale (texel) · ที่เหลือหม่นลง frostDull */
const COVER = Object.freeze({ up: 0.3, steep: 0.5, scale: 18, color: '#EEF3F7', leafDry: 0.5, leafDryTone: [1.25, 1.0, 0.42], leafWinter: 0.3, frost: 0.6, frostDull: 0.6, frostScale: 12, frostColor: '#DCE6EC' });
/** ผิวน้ำ : river = ระนาบแม่น้ำ (ลำน้ำ + ช่องติดกัน) rise = ขึ้นสูงสุดเหนือผิวน้ำเดิมตอนหลาก · sink = ต่ำกว่าผิวเดิมตอนปกติ (ซ่อน) · skirt = ผนังน้ำที่ขอบแผนที่
 *  flood = น้ำท่วมช่องริมน้ำ depth = ผิวน้ำยกสูงสุดกลางช่อง (จาก พื้น − sink) · riseMin/fallMin = นาทีเกมที่น้ำขึ้นเต็ม/ลดหมด
 *          ผิวน้ำลาดลงหาขอบที่ติดช่องแห้ง (กลางขอบแห้งยกแค่ edgeGain ของความลึก · มุมแห้ง cornerGain ให้แนวน้ำโค้ง) น้ำจึงแผ่ออกเองตอนน้ำขึ้น
 *          shore = ตัดผิวน้ำที่ลึกไม่ถึง [ต่ำสุด, สูงสุด] ตามสนามสุ่มขนาด shoreScale (texel) ให้แนวน้ำหยัก · foam = แถบน้ำตื้นสีโคลนถัดจากแนวน้ำ (หน่วยโลกของความลึก)
 *  ripple = ริ้วสว่าง/มืด · glint = ประกาย · texel = พิกเซลต่อหน่วยโลก (เท่าเทกเจอร์พื้น) · far = ค่าพื้นของจุดที่ไม่ตัดแนวน้ำ (แม่น้ำ ผนังน้ำ) */
const WATER = Object.freeze({
  river: Object.freeze({ color: '#2FA9A6', rise: 0.34, sink: 0.03, skirt: 0.5, show: 0.01 }),
  flood: Object.freeze({ color: '#3F9C92', depth: 0.24, riseMin: 90, fallMin: 180, sink: 0.04, edgeGain: 0.4, cornerGain: 0.1, shore: [0.03, 0.12], shoreScale: 5, foam: 0.03, foamColor: '#8FA58A' }),
  opacity: 0.88, roughness: 0.28, metalness: 0.08, ripple: 0.14, glint: '#C8EEE8', order: 1, texel: TEX.size / TEX.units, far: -100,
});
/** อนุภาค (Points ชุดเดียว · ตำแหน่งคำนวณใน shader จากเวลา ไม่มีงาน CPU ต่อเฟรม) : count = จำนวนต่อชนิด · fall = ตก (หน่วย/วิ) · drift = [x, z] ลมพา · sway = ส่ายข้าง
 *  size = ขนาดสไปรต์ (พิกเซลภาพ ที่โหมด pixel) · height/floor = กล่องแนวตั้ง (y โลก) · alpha · rain เป็นเส้นเฉียง 1 พิกเซล (slant = เอนต่อความยาว)
 *  ความสว่างตามแสงฟ้า : hemi.intensity ÷ litRef (ค่ากลางวัน) ไม่ต่ำกว่า litMin (กลางคืนเห็นจาง ๆ) · box = ขยายกล่องรอบจุดมองเท่านี้ของครึ่งจอ · order = renderOrder · dustShare = ส่วนของฝุ่นที่โผล่ตอนแล้งสุด */
const PARTICLE = Object.freeze({
  povRise: 2, povHalf: 7,
  rain: Object.freeze({ count: 1500, fall: 15, drift: [1.6, 0.6], sway: 0, size: 8, height: 12, floor: -1, alpha: 0.5, color: '#C9D8E6' }),
  snow: Object.freeze({ count: 1300, fall: 1.2, drift: [0.35, 0.15], sway: 0.35, size: 2, height: 10, floor: -1, alpha: 0.95, color: '#F6F9FC' }),
  dust: Object.freeze({ count: 260, fall: 0.06, drift: [0.45, 0.2], sway: 0.3, size: 1, height: 2.2, floor: 0, alpha: 0.6, color: '#E2CB94' }),
  slant: 0.3, box: 1.1, order: 6, seed: 4242, dustShare: 0.7, litRef: 1.15, litMin: 0.18,
});
const KINDS = Object.freeze(['rain', 'snow', 'dust']);
const DAY_MIN = 24 * 60, HOUR_MIN = 60;

// ====================== ตัวช่วย ======================
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const num = (v) => v.toFixed(4);
/** สี hex → vec3 ของ GLSL (ค่า linear เท่าที่ three ใช้คำนวณแสง) */
const vec3Hex = (hex) => { const c = new Color(hex); return `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`; };
const vec3Of = (a) => `vec3(${a.map(num).join(', ')})`;
const centerOf = (t) => [t.px * S3, t.py * S3];
const groundY = (t, map) => tileTopY(t, 1, map);
const RIVER_Y = TIER.y[0];
const CORNER = Array.from({ length: 6 }, (_, i) => { const a = ((60 * i - 30) * Math.PI) / 180; return [Math.cos(a), Math.sin(a)]; });

/** ชนิดอากาศของวันจาก sim */
const kindOf = (wx) => (wx.rain ? 'rain' : wx.snow ? 'snow' : wx.drought ? 'drought' : 'calm');

/** ค่าบังคับจาก URL : { kind, day, flood } (null = ไม่บังคับ) */
function previewOf(q) {
  const raw = q.get(PREVIEW.kind), kind = raw ? PREVIEW.alias[raw] || null : null, day = Number(q.get(PREVIEW.day));
  if (!kind && !q.has(PREVIEW.day)) return null;
  return { kind, flood: raw === PREVIEW.flood, day: q.has(PREVIEW.day) && Number.isFinite(day) ? day : kind ? PREVIEW.dayDefault : null };
}

/** สัดส่วนของฤดูที่ผ่านไป 0..1 (รวมเศษของ tick ให้ไล่ต่อเนื่อง) · ฤดูแรกของเกม (ปี 1 ฤดูแรก) ไม่มีฤดูก่อนหน้า = ใช้ค่าปลายฤดูตลอด (ไม่มีหิมะละลาย) */
function seasonFrac(snap, alpha, pv) {
  const days = snap.clock.daysPerSeason || GAME_META.daysPerSeason;
  if (pv && pv.day !== null) return clamp01((pv.day - 1) / days);
  const c = snap.clock;
  if (c.year === 1 && c.season === SEASONS[0].id) return 1;
  const mins = (c.day - 1) * DAY_MIN + c.minute + alpha * GAME_META.minutesPerTick;
  return clamp01(mins / (days * DAY_MIN));
}

/** ค่าทุกช่องของวันนี้ลงใน out (ไม่สร้าง object ใหม่) */
function computeChannels(out, kind, f) {
  const table = RAMPS[kind] || RAMPS.calm;
  for (let i = 0; i < CHANNELS.length; i++) {
    const r = table[CHANNELS[i]];
    out[CHANNELS[i]] = r ? r[0] + (r[1] - r[0]) * smooth(clamp01((f - r[2]) / (r[3] - r[2]))) : 0;
  }
}

/** ความแรงของฝนช่วงนี้ 0..1 (ทวนซ้ำได้จาก tick) */
function gustAt(snap, alpha) {
  const h = ((snap.tick + alpha) * GAME_META.minutesPerTick) / HOUR_MIN / GUST.hours, i = Math.floor(h), k = smooth(h - i);
  const a = tileHash(i, 1, GUST.salt), b = tileHash(i + 1, 1, GUST.salt);
  return a + (b - a) * k;
}

// ====================== shader ======================
const UNIFORMS_GLSL = 'uniform float uWxWet; uniform float uWxSnow; uniform float uWxDry; uniform float uWxPuddle; uniform float uWxLow; uniform float uWxRain; uniform float uWxTime;';
const NOISE_GLSL = `
float wxHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743); }
float wxNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wxHash(i), wxHash(i + vec2(1.0, 0.0)), f.x), mix(wxHash(i + vec2(0.0, 1.0)), wxHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float wxPatch(vec2 px, float scale) { return 0.85 * wxNoise(px / scale) + 0.15 * wxHash(px); }
float wxLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }`;

/** shader พื้น : ผิวบน (top) หญ้าแห้ง เปียก แอ่งน้ำ หิมะ · ผนัง (wall) เปียก คราบตลิ่ง · น้ำ (water) ขุ่น/น้ำแข็ง · คืนสีใหม่ + r = (น้ำหนัก, ความหยาบเป้า) */
function terrainGlsl() {
  const G = GROUND, N = `${TEX.size}.0`, P = G.patch;
  return `
vec3 wxSnowTex() {
  vec2 t = min(floor(fract(vWuv) * ${N}), ${N} - 1.0), org = vec2(mod(${CELL.snow}.0, ${TEX.grid}.0), floor(${CELL.snow}.0 / ${TEX.grid}.0)) * ${N};
  return texture2D(uTerrainAtlas, (org + t + 0.5) / ${TEX.size * TEX.grid}.0).rgb;
}
float wxDryWeight(float cell) { return cell < 1.5 ? 1.0 : cell < 2.5 ? ${num(G.forestDry)} : (cell > 3.5 && cell < 4.5) ? ${num(G.marshDry)} : 0.0; }
bool wxPuddleCell(float cell) { return cell < 0.5 || (cell > 2.5 && cell < 4.5); }
vec3 wxPuddle(vec3 c, float cell, vec2 px, inout vec2 r) {
  if (uWxPuddle <= 0.0 || !wxPuddleCell(cell)) return c;
  vec2 q = px / ${num(WATER.texel * G.puddleScale)};
  float n = 0.7 * wxNoise(q + 31.0) + 0.3 * wxNoise(q * 2.7 + 7.0), thr = 1.0 - ${num(G.puddleCover)} * uWxPuddle;
  if (n > thr) { r = vec2(1.0, ${num(G.puddleRough)}); return mix(${vec3Hex(G.puddle)}, ${vec3Hex(G.glint)}, step(1.0 - 0.03 * uWxRain, wxHash(px + floor(uWxTime * 7.0)))); }
  return n > thr - ${num(G.rim)} ? mix(c, ${vec3Hex(G.puddleRim)}, 0.55) : c;
}
vec3 wxTop(vec3 c, float cell, vec2 px, inout vec2 r) {
  float dw = uWxDry * wxDryWeight(cell);
  c = mix(c, vec3(wxLum(c)) * ${vec3Of(G.dryTone)}, dw * ${num(G.dryMix)} * (0.3 + 0.7 * step(wxPatch(px, ${num(P.dry)}), dw * 0.8)));
  c *= 1.0 - ${num(G.wetDark)} * uWxWet;
  r = vec2(uWxWet, ${num(G.wetRough)});
  c = wxPuddle(c, cell, px, r);
  float s = step(wxPatch(px, ${num(P.snow)}), uWxSnow * 1.25 - 0.12);
  return mix(c * mix(vec3(1.0), ${vec3Of(G.cool)}, uWxSnow), wxSnowTex(), s);
}
vec3 wxWall(vec3 c, float cell, inout vec2 r) {
  c *= 1.0 - ${num(G.wetDark)} * uWxWet;
  r = vec2(uWxWet, ${num(G.wetRough)});
  float y = vWuv.y * ${num(TEX.units)}, edge = step(${CELL.edgeU - 0.5}, cell);
  if (uWxLow > 0.001 && edge < 0.5 && y > ${num(RIVER_Y - 0.02)} && y < ${num(RIVER_Y)} + ${num(G.lowBand)} * uWxLow) c = mix(c, ${vec3Hex(G.crust)}, 0.75);
  return c * mix(vec3(1.0), ${vec3Of(G.cool)}, uWxSnow);
}
vec3 wxWater(vec3 c, vec2 px, inout vec2 r) {
  float bed = vTex.z + (wxPatch(px, ${num(G.bed.patch)}) - 0.5) * ${num(G.bed.rag)} * min(1.0, uWxLow * 4.0) - 1.0 + ${num(G.bed.reach)} * uWxLow;
  if (uWxLow > 0.001 && bed > 0.0) { r = vec2(1.0, ${num(G.bed.rough)}); return mix(${vec3Hex(G.bed.color)}, ${vec3Hex(G.bed.dampColor)}, step(bed, ${num(G.bed.damp)})) * (0.94 + 0.12 * wxHash(px)); }
  c = mix(c, c * ${vec3Of(G.dryWater)}, uWxDry * 0.7);
  c = mix(c, vec3(wxLum(c)), 0.3 * uWxWet);
  return mix(c, ${vec3Hex(G.ice)}, ${num(G.iceMix)} * step(wxPatch(px, ${num(P.ice)}), uWxSnow * 0.95 - 0.2));
}
vec3 wxTerrain(vec3 c, out vec2 r) {
  float cell = floor(vTex.x + 0.5), mode = floor(vTex.y + 0.5);
  vec2 px = floor(vWuv * ${N});
  r = vec2(0.0);
  if (mode > 1.5) return wxWater(c, px, r);
  if (mode > 0.5) return wxWall(c, cell, r);
  return wxTop(c, cell, px, r);
}`;
}

/** ตำแหน่งโลกของจุด (รองรับ InstancedMesh) → varying vWxW */
const WORLD_VERT = `#include <project_vertex>
vec4 wxW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wxW = instanceMatrix * wxW;
#endif
vWxW = (modelMatrix * wxW).xyz;`;

/** หิมะบนผิวหันขึ้น (+ ใบไม้เหลือง/หม่นเมื่อ leaf · + น้ำค้างแข็งทั้งต้นเมื่อ frost) · ต่อหลัง normal_fragment_maps (normal ใน view space พร้อมแล้ว) */
function coverGlsl(leaf, frost) {
  const C = COVER, tex = num(WATER.texel);
  const frostPart = frost ? `
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wxLum(diffuseColor.rgb)), uWxSnow * ${num(C.frostDull)});
  diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3Hex(C.frostColor)}, ${num(C.frost)} * step(wxPatch(wxPx, ${num(C.frostScale)}), uWxSnow * 1.2 - 0.15));` : '';
  const leafPart = leaf ? `
  float wxLeaf = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 8.0, 0.0, 1.0), wxL = wxLum(diffuseColor.rgb);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wxL) * ${vec3Of(C.leafDryTone)}, uWxDry * ${num(C.leafDry)} * wxLeaf);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wxL), uWxSnow * ${num(C.leafWinter)} * wxLeaf);` : '';
  return `#include <normal_fragment_maps>
{
  vec3 wxN = inverseTransformDirection(normal, viewMatrix);
  vec2 wxPx = floor(vWxW.xz * ${tex}) + floor(vWxW.y * ${tex}) * vec2(7.0, 13.0);${leafPart}
  float wxS = step(${num(C.up)}, wxN.y) * step(wxPatch(wxPx, ${num(C.scale)}), uWxSnow * 1.25 - 0.15 - ${num(C.steep)} * max(0.0, 0.75 - wxN.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3Hex(C.color)}, wxS);${frostPart}
}`;
}

/** ความลึกเหนือพื้นของจุดผิวน้ำ → varying vWxDepth (aWxGround = ระดับพื้นของช่อง · WATER.far = ไม่ตัด) */
const DEPTH_VERT = 'vWxW = (modelMatrix * wxW).xyz;';
const addDepth = (sh) => { sh.vertexShader = 'attribute float aWxGround; varying float vWxDepth;\n' + sh.vertexShader.replace(DEPTH_VERT, `${DEPTH_VERT}\nvWxDepth = vWxW.y - aWxGround;`); };

/** แนวน้ำหยัก (ตัดส่วนตื้น) + แถบน้ำตื้น + ริ้วน้ำ + ประกาย (พิกเซลตามพิกัดโลก) ต่อหลัง color_fragment ของวัสดุผิวน้ำ */
const WATER_FRAG = `#include <color_fragment>
{
  vec2 wxPx = floor(vWxW.xz * ${num(WATER.texel)});
  float wxCut = vWxDepth - mix(${num(WATER.flood.shore[0])}, ${num(WATER.flood.shore[1])}, wxNoise(wxPx / ${num(WATER.flood.shoreScale)}));
  if (wxCut < 0.0) discard;
  diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3Hex(WATER.flood.foamColor)}, 0.6 * step(wxCut, ${num(WATER.flood.foam)}));
  float wxBand = wxNoise(vec2(wxPx.x / 10.0 + uWxTime * 0.9, wxPx.y / 3.0 - uWxTime * 0.3));
  diffuseColor.rgb *= 1.0 + ${num(WATER.ripple)} * (step(0.68, wxBand) - step(wxBand, 0.3));
  diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3Hex(WATER.glint)}, step(0.994, wxHash(wxPx + floor(uWxTime * 3.0))));
}`;

/** ต่อ onBeforeCompile เดิมของวัสดุ (ถ้ามี) แล้วแก้ shader เพิ่ม · key = ชื่อแคชโปรแกรม */
function chainShader(mat, uni, key, edit) {
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    if (base) base.call(mat, sh, renderer);
    Object.assign(sh.uniforms, uni);
    edit(sh);
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

/** hook = จุดเกาะของวัสดุที่เขียน project_vertex เอง (ต้นพืชโยกตามลม : mvPosition ตรงนั้นคือตำแหน่งหลัง instance ก่อนเข้ากล้อง) */
const addWorldPos = (sh, hook) => {
  const body = hook ? sh.vertexShader.replace(hook, 'vWxW = (modelMatrix * mvPosition).xyz;') : sh.vertexShader.replace('#include <project_vertex>', WORLD_VERT);
  sh.vertexShader = 'varying vec3 vWxW;\n' + body;
};
const addFragDefs = (sh, extra = '') => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${UNIFORMS_GLSL}\n${NOISE_GLSL}\n${extra}\nvoid main() {`); };

function patchTerrain(mat, uni) {
  chainShader(mat, uni, 'terrain3d-atlas-wx', (sh) => {
    addFragDefs(sh, terrainGlsl());
    sh.fragmentShader = sh.fragmentShader
      .replace(TERRAIN_HOOK, 'vec2 wxR; tAlb = wxTerrain(tAlb, wxR);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, wxR.y, wxR.x);');
  });
}

/** opt = { leaf: ใบไม้เหลือง/หม่น, frost: น้ำค้างแข็งทั้งต้น, hook: จุดเกาะตำแหน่งโลก (ดู addWorldPos) } */
function patchCover(mat, uni, key, opt = {}) {
  chainShader(mat, uni, key, (sh) => {
    addWorldPos(sh, opt.hook);
    addFragDefs(sh, 'varying vec3 vWxW;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', coverGlsl(!!opt.leaf, !!opt.frost));
  });
}

function waterMaterial(uni) {
  const mat = new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: WATER.opacity, roughness: WATER.roughness, metalness: WATER.metalness });
  chainShader(mat, uni, 'wx-water', (sh) => {
    addWorldPos(sh);
    addDepth(sh);
    addFragDefs(sh, 'varying vec3 vWxW; varying float vWxDepth;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', WATER_FRAG);
  });
  return mat;
}

// ====================== ผิวน้ำ (แม่น้ำหลาก · น้ำท่วม) ======================
/** ตัวสะสมจุด : pos (y = base ตอนสร้าง) · base · ground = ระดับพื้นของช่อง (ตัดแนวน้ำ · WATER.far = ไม่ตัด)
 *  gain = ส่วนของความลึกที่จุดนี้ยกขึ้น (1 = เต็ม · 0 = อยู่ที่ base · ติดลบ = กดลง) · slots = ช่องท่วม (สูงสุด 3) ที่จุดนี้ใช้ระดับน้ำเฉลี่ย (-1 = ไม่มี) */
const NO_SLOT = Object.freeze([-1, -1, -1]);
const makeWaterBuf = (hex) => ({ pos: [], base: [], ground: [], gain: [], slots: [], rgb: new Color(hex).toArray() });
function put(b, x, z, base, ground = WATER.far, gain = 0, slots = NO_SLOT) { b.pos.push(x, base, z); b.base.push(base); b.ground.push(ground); b.gain.push(gain); b.slots.push(...slots); }

/** ฝาหกเหลี่ยมของช่อง t (หันขึ้น · ระดับคงที่) */
function pushTop(b, t, base) {
  const [cx, cz] = centerOf(t);
  for (let i = 0; i < 6; i++) {
    const p = CORNER[i], q = CORNER[(i + 1) % 6];
    put(b, cx, cz, base); put(b, cx + q[0], cz + q[1], base); put(b, cx + p[0], cz + p[1], base);
  }
}

/** ผนังน้ำ (หันออก) จากจุดบน P → Q ({ x, z, gain, slots } ยกตามระดับน้ำ) ลงถึงระดับ bottom (คงที่) */
function pushSkirt(b, P, Q, top, bottom) {
  const up = (v) => put(b, v.x, v.z, top, WATER.far, v.gain, v.slots), down = (v) => put(b, v.x, v.z, bottom);
  up(P); up(Q); down(Q);
  up(P); down(Q); down(P);
}

function waterGeometry(b) {
  const g = new BufferGeometry(), n = b.pos.length / 3, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(b.rgb, i * 3);
  g.setAttribute('position', new Float32BufferAttribute(b.pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('aWxGround', new Float32BufferAttribute(b.ground, 1));
  g.setAttribute('normal', new Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));   // ผิวน้ำรับแสงเท่ากันทั้งฝาและผนังน้ำ (ไม่ให้ผนังน้ำเป็นเส้นมืด)
  g.userData = { base: Float32Array.from(b.base), gain: Float32Array.from(b.gain), slots: Int16Array.from(b.slots) };
  return g;
}

function waterMesh(geo, mat) {
  const m = new Mesh(geo, mat);
  m.renderOrder = WATER.order;
  m.receiveShadow = true;
  m.frustumCulled = false;
  m.raycast = () => {};   // ไม่ให้ผิวน้ำบังการแตะเลือกช่อง (world3d pickAt)
  return m;
}

/** ระนาบแม่น้ำ (y = 0 · mesh.position.y ยกทั้งผืน) : ลำน้ำ + ช่องติดลำน้ำ (มุมที่ลาดลงถึงระดับน้ำอยู่ในช่องเหล่านี้) · ผนังน้ำเฉพาะขอบแผนที่ */
function riverGeometry(map) {
  const b = makeWaterBuf(WATER.river.color), set = new Set();
  for (const t of map.tiles) {
    if (t.type !== TILE_TYPE.stream) continue;
    set.add(t);
    for (let e = 0; e < 6; e++) { const n = neighbor(map, t, e); if (n) set.add(n); }
  }
  for (const t of set) {
    pushTop(b, t, 0);
    for (let e = 0; e < 6; e++) if (!neighbor(map, t, e)) pushSkirt(b, rimPoint(t, CORNER[e]), rimPoint(t, CORNER[(e + 1) % 6]), 0, -WATER.river.skirt);
  }
  return waterGeometry(b);
}
const rimPoint = (t, c) => { const [cx, cz] = centerOf(t); return { x: cx + c[0], z: cz + c[1], gain: 0, slots: NO_SLOT }; };

/** จุดของผิวน้ำท่วมช่อง t (slot s) : กลางช่อง + มุม 6 + กลางขอบ 6 · ขอบเปียก (ติดช่องท่วมพื้นระดับเดียวกัน หรือติดลำน้ำ) = ยกเต็ม · ขอบแห้ง = ยกน้อย (edgeGain / cornerGain)
 *  จุดที่ใช้ร่วมกับช่องท่วมข้างเคียงใช้ระดับน้ำเฉลี่ยของทุกช่องที่แตะจุดนั้น (ผิวน้ำต่อกันสนิทแม้น้ำขึ้นไม่พร้อมกัน) */
function floodPoints(map, t, s, slotOf) {
  const [cx, cz] = centerOf(t), g = groundY(t, map), near = CORNER.map((_, e) => neighbor(map, t, e));
  const joined = near.map((n) => (n && slotOf.has(n.idx) && groundY(n, map) === g ? slotOf.get(n.idx) : -1));
  const river = near.map((n) => !!n && n.type === TILE_TYPE.stream), wet = near.map((_, e) => joined[e] >= 0 || river[e]);
  const corner = CORNER.map((c, i) => { const a = (i + 5) % 6; return { x: cx + c[0], z: cz + c[1], gain: wet[a] && wet[i] ? 1 : WATER.flood.cornerGain, slots: [s, joined[a], joined[i]] }; });
  const mid = CORNER.map((c, e) => { const q = CORNER[(e + 1) % 6]; return { x: cx + (c[0] + q[0]) / 2, z: cz + (c[1] + q[1]) / 2, gain: wet[e] ? 1 : WATER.flood.edgeGain, slots: [s, joined[e], -1] }; });
  return { center: { x: cx, z: cz, gain: 1, slots: [s, -1, -1] }, corner, mid, river, ground: g };
}

/** น้ำท่วม : ผิวน้ำของทุกช่องในชุด (พัด 12 ชิ้นจากกลางช่อง) + ผนังน้ำลงถึงแม่น้ำที่ขอบติดลำน้ำ */
function floodGeometry(map, tiles, slotOf) {
  const b = makeWaterBuf(WATER.flood.color), F = WATER.flood;
  tiles.forEach((t, s) => {
    const P = floodPoints(map, t, s, slotOf), base = P.ground - F.sink, top = (v) => put(b, v.x, v.z, base, P.ground, v.gain, v.slots);
    for (let e = 0; e < 6; e++) {
      const run = [P.corner[e], P.mid[e], P.corner[(e + 1) % 6]];
      for (let k = 0; k < 2; k++) { top(P.center); top(run[k + 1]); top(run[k]); }
      if (P.river[e]) for (let k = 0; k < 2; k++) pushSkirt(b, run[k], run[k + 1], base, RIVER_Y - F.sink);
    }
  });
  return waterGeometry(b);
}

/** ตั้ง y ของทุกจุดจากระดับน้ำต่อช่อง (เฉพาะตอนน้ำกำลังขึ้น/ลง) */
function liftFlood(geo, level) {
  const { base, gain, slots } = geo.userData, pos = geo.attributes.position, d = WATER.flood.depth;
  for (let i = 0; i < base.length; i++) {
    let sum = 0, n = 0;
    for (let k = i * 3; k < i * 3 + 3; k++) if (slots[k] >= 0) { sum += level[slots[k]]; n++; }
    pos.array[i * 3 + 1] = base[i] + (n ? (d * gain[i] * sum) / n : 0);
  }
  pos.needsUpdate = true;
}

const sameList = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/** รายการท่วมเปลี่ยน (หรือหมอกเปลี่ยน) : ชุดใหม่ = ช่องที่ยังมีน้ำ + ช่องที่ท่วมวันนี้ (เฉพาะที่เห็น) · สร้าง geometry ใหม่ · first = ข้ามการไล่ระดับ */
function rebuildFlood(fl, snap, list, first) {
  const old = new Map(fl.tiles.map((t, i) => [t.idx, fl.level[i]])), want = new Set(list.filter((i) => snap.vis[i] === 1));
  const tiles = snap.map.tiles.filter((t) => want.has(t.idx) || old.get(t.idx) > 0);
  fl.tiles = tiles;
  fl.target = Float32Array.from(tiles, (t) => (want.has(t.idx) ? 1 : 0));
  fl.level = Float32Array.from(tiles, (t, i) => (first ? fl.target[i] : old.get(t.idx) || 0));
  fl.want = list.slice();
  fl.vis = snap.rev.vis;
  fl.map = snap.map;
  fl.stale = false;
  if (fl.mesh) { fl.scene.remove(fl.mesh); fl.mesh.geometry.dispose(); fl.mesh = null; }
  if (!tiles.length) return;
  fl.mesh = waterMesh(floodGeometry(snap.map, tiles, new Map(tiles.map((t, i) => [t.idx, i]))), fl.mat);
  fl.scene.add(fl.mesh);
  liftFlood(fl.mesh.geometry, fl.level);
}

/** ไล่ระดับน้ำต่อช่องตามนาทีเกมที่ผ่านไป (หยุดเกม = น้ำหยุด) */
function stepFlood(fl, gameMin) {
  const dMin = fl.lastMin < 0 ? 0 : Math.max(0, gameMin - fl.lastMin), F = WATER.flood;
  fl.lastMin = gameMin;
  let moved = false;
  for (let i = 0; i < fl.level.length; i++) {
    const tg = fl.target[i], lv = fl.level[i];
    if (lv === tg) continue;
    fl.level[i] = tg > lv ? Math.min(tg, lv + dMin / F.riseMin) : Math.max(tg, lv - dMin / F.fallMin);
    if (fl.level[i] === 0) fl.stale = true;   // ช่องนี้น้ำลดหมด : สร้างผิวน้ำใหม่โดยไม่มีช่องนี้ (ขอบข้างเคียงกลับเป็นขอบแห้ง)
    moved = true;
  }
  if (moved && fl.mesh) liftFlood(fl.mesh.geometry, fl.level);
}

/** ช่องท่วมที่บังคับจาก ?wx=flood : ช่องริมน้ำที่ hash ต่ำกว่า floodShare (แคชต่อแผนที่) */
function previewFlood(fl, map) {
  if (fl.previewMap !== map) {
    fl.previewMap = map;
    fl.previewList = map.tiles.filter((t) => t.type === TILE_TYPE.riverbank && tileHash(t.x, t.y, PREVIEW.salt) < PREVIEW.floodShare).map((t) => t.idx);
  }
  return fl.previewList;
}

// ====================== อนุภาค (ฝน หิมะ ฝุ่น) ======================
const glslKind = (k) => { const P = PARTICLE[k]; return { m: `vec4(${[P.fall, ...P.drift, P.sway].map(num).join(', ')})`, s: `vec4(${[P.size, P.height, P.alpha, P.floor].map(num).join(', ')})`, c: vec3Hex(P.color) }; };

function precipShaders() {
  const [r, s, d] = KINDS.map(glslKind);
  const vertex = `
attribute vec4 aSeed; attribute float aKind;
uniform float uTime; uniform vec3 uCenter; uniform float uPeak; uniform float uHalf; uniform vec3 uAmt; uniform float uPx;
varying float vKind; varying float vArt; varying float vAlpha; varying vec3 vTint;
vec4 pick(vec4 a, vec4 b, vec4 c, float k) { return k < 0.5 ? a : k < 1.5 ? b : c; }
void main() {
  vec4 m = pick(${r.m}, ${s.m}, ${d.m}, aKind), sz = pick(${r.s}, ${s.s}, ${d.s}, aKind);
  float amt = aKind < 0.5 ? uAmt.x : aKind < 1.5 ? uAmt.y : uAmt.z;
  vKind = aKind; vArt = sz.x; vAlpha = sz.z; vTint = aKind < 0.5 ? ${r.c} : aKind < 1.5 ? ${s.c} : ${d.c};
  if (aSeed.w >= amt) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float span = 2.0 * uHalf, sp = 0.75 + 0.5 * fract(aSeed.x * 7.13 + aSeed.y * 3.1);
  float height = sz.y + (aKind < 1.5 ? uPeak : 0.0);
  float y = sz.w + height * fract(aSeed.z - uTime * m.x * sp / height);
  vec2 xz = aSeed.xy * span + m.yz * uTime * sp + m.w * vec2(sin(uTime * 1.3 + aSeed.x * 40.0), cos(uTime * 1.1 + aSeed.y * 40.0));
  vec2 eye = vec2(viewMatrix[0][2], viewMatrix[2][2]) / max(viewMatrix[1][2], 0.01);
  vec2 center = uCenter.xz + (y - uCenter.y) * eye;
  xz = center + (fract((xz - center) / span + 0.5) - 0.5) * span;
  gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, y, xz.y, 1.0);
  gl_PointSize = sz.x * uPx;
}`;
  const fragment = `
uniform float uLit;
varying float vKind; varying float vArt; varying float vAlpha; varying vec3 vTint;
void main() {
  if (vKind < 0.5) {
    vec2 a = floor(gl_PointCoord * vArt);
    if (abs(a.x - floor((0.5 + (a.y / vArt - 0.5) * ${num(PARTICLE.slant)}) * vArt)) > 0.5) discard;
  }
  gl_FragColor = vec4(vTint * uLit, vAlpha);
  #include <colorspace_fragment>
}`;
  return { vertex, fragment };
}

/** Points ชุดเดียว : aSeed = [x, z, เฟสแนวตั้ง, ลำดับ 0..1 ในชนิด] (โผล่เมื่อลำดับ < ความแรงของชนิดนั้น) · aKind = 0 ฝน 1 หิมะ 2 ฝุ่น */
function createPrecip(scene) {
  const total = KINDS.reduce((n, k) => n + PARTICLE[k].count, 0), seed = new Float32Array(total * 4), kind = new Float32Array(total), rnd = mulberry32(PARTICLE.seed);
  let i = 0;
  KINDS.forEach((k, ki) => {
    const n = PARTICLE[k].count;
    for (let j = 0; j < n; j++, i++) { seed.set([rnd(), rnd(), rnd(), j / n], i * 4); kind[i] = ki; }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(total * 3), 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
  g.setAttribute('aKind', new Float32BufferAttribute(kind, 1));
  const uni = { uTime: { value: 0 }, uCenter: { value: new Vector3() }, uPeak: { value: 0 }, uHalf: { value: 1 }, uAmt: { value: new Vector3() }, uPx: { value: 1 }, uLit: { value: 1 } };
  const { vertex, fragment } = precipShaders();
  const pts = new Points(g, new ShaderMaterial({ uniforms: uni, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false }));
  pts.frustumCulled = false;
  pts.renderOrder = PARTICLE.order;
  scene.add(pts);
  return { pts, uni, projection: new Matrix4(), frustum: new Frustum() };
}

/** หายอดสูงสุดจากกล่อง Chunk ที่ตัดกับจอ กล้องอาจมองเห็นเขาสูงแม้โฟกัสอยู่ที่ราบ */
function precipPeak(pr, view) {
  const { camera, state } = view.rig;
  pr.frustum.setFromProjectionMatrix(pr.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let peak = Math.max(0, state.fy);
  for (const mesh of view.terrainChunks) {
    const box = mesh.geometry.boundingBox;
    if (mesh.visible && box.max.y > peak && pr.frustum.intersectsBox(box)) peak = box.max.y;
  }
  return peak;
}

/** วางกล่องอนุภาครอบจุดมอง (ขนาดตามซูม) · uPx = พิกเซลบัฟเฟอร์ต่อพิกเซลภาพ (โหมด pixel = 1 · crisp = DPR × 2) */
function aimPrecip(pr, view, ch, time) {
  const st = view.rig.state, el = view.renderer.domElement, cssH = el.clientHeight || 1, aspect = (el.clientWidth || 1) / cssH;
  const u = pr.uni, on = ch.rainfall + ch.snowfall + ch.dust > 0;
  pr.pts.visible = on;
  if (!on) return;
  u.uTime.value = time;
  u.uCenter.value.set(st.fx, st.fy, st.fz);
  u.uPeak.value = st.pov ? st.fy + PARTICLE.povRise : precipPeak(pr, view);   // มุมมองตัวละคร : กล่องเล็กรอบตัวพอ
  u.uHalf.value = st.pov ? PARTICLE.povHalf : (CAM.viewHalf / st.zoom) * Math.hypot(aspect, 1 / Math.sin((st.tilt * Math.PI) / 180)) * PARTICLE.box;
  u.uAmt.value.set(ch.rainfall, ch.snowfall, ch.dust * PARTICLE.dustShare);
  u.uPx.value = Math.max(1, Math.round((el.height / cssH) * 2));
  u.uLit.value = Math.min(1, Math.max(PARTICLE.litMin, view.lights.hemi.intensity / PARTICLE.litRef));
}

// ====================== แสง ======================
const greyOut = (c, k) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k; };
const tintBy = (c, m, k) => { c.r *= 1 + (m[0] - 1) * k; c.g *= 1 + (m[1] - 1) * k; c.b *= 1 + (m[2] - 1) * k; };

/** ปรับแสงที่ terrain3d เพิ่งตั้งตามเวลา (ทุกเฟรม) : ฟ้าครึ้มตอนฝน/หิมะตก · แดดเย็นตอนหิมะคลุม · แดดอุ่นตอนแล้ง */
function applyLight(view, ch) {
  const L = view.lights, o = Math.max(ch.rainfall, ch.snowfall * LIGHT.snowCloud), bg = view.scene.background;
  L.sun.intensity *= 1 - LIGHT.sunCut * o;
  L.hemi.intensity *= 1 - LIGHT.hemiCut * o;
  greyOut(L.sun.color, LIGHT.grey * o);
  greyOut(L.hemi.color, LIGHT.hemiGrey * o);
  tintBy(L.sun.color, LIGHT.cool, ch.snow);
  tintBy(L.sun.color, LIGHT.warm, ch.dry);
  greyOut(bg, LIGHT.bgGrey * o);
  bg.multiplyScalar(1 - LIGHT.bgDim * o);
  tintBy(bg, LIGHT.warm, ch.dry);
}

// ====================== ตัวหลัก ======================
/** ระนาบแม่น้ำ : สร้างครั้งเดียวต่อแผนที่ · ยกตามระดับน้ำหลาก (ปกติ/น้ำลด = ซ่อน) */
function syncRiver(river, scene, water, map, level) {
  if (river.map !== map) {
    if (river.mesh) { scene.remove(river.mesh); river.mesh.geometry.dispose(); }
    river.map = map;
    river.mesh = waterMesh(riverGeometry(map), water);
    scene.add(river.mesh);
  }
  const up = Math.max(0, level), R = WATER.river;
  river.mesh.visible = up > R.show;
  river.mesh.position.y = RIVER_Y - R.sink + R.rise * up;
}

/** น้ำท่วม : รายการจาก sim (หรือ ?wx=flood) · สร้างใหม่เมื่อรายการ/หมอกเปลี่ยน แล้วไล่ระดับตามนาทีเกม */
function syncFlood(fl, pv, snap, alpha) {
  const list = pv && pv.flood ? previewFlood(fl, snap.map) : snap.weather.flooded, first = fl.lastMin < 0 || fl.map !== snap.map;
  if (first) { fl.tiles = []; fl.level = new Float32Array(0); }   // เริ่มดู หรือเปลี่ยนแผนที่ (เกมใหม่/โหลดเซฟ) : ไม่ยกระดับน้ำของแผนที่เก่ามาใช้
  if (first || fl.stale || !sameList(list, fl.want) || fl.vis !== snap.rev.vis) rebuildFlood(fl, snap, list, first);
  stepFlood(fl, (snap.tick + alpha) * GAME_META.minutesPerTick);
}

/** ค่าช่องอากาศ → uniform ที่ shader พื้น/อาคาร/ต้นไม้/ผิวน้ำใช้ร่วม (เปียกหายเมื่อหิมะคลุม) */
function setUniforms(uni, ch, gust, time) {
  uni.uWxWet.value = ch.wet * (1 - ch.snow);
  uni.uWxSnow.value = ch.snow;
  uni.uWxDry.value = ch.dry;
  uni.uWxPuddle.value = ch.puddle;
  uni.uWxLow.value = Math.max(0, -ch.river);
  uni.uWxRain.value = ch.rainfall * gust;
  uni.uWxTime.value = time;
}

/** createWeather3d(view, params) → { update(snap, alpha, dt), channels() } · view = ผลของ createTerrain3d · params = URLSearchParams (?wx= ?wxday=)
 *  เรียก update ทุกเฟรมหลัง view.setMinute (แสงถูกตั้งใหม่ทุกเฟรม จึงคูณทับได้ไม่สะสม) และก่อน view.render */
export function createWeather3d(view, params) {
  const pv = previewOf(params), ch = Object.fromEntries(CHANNELS.map((k) => [k, 0]));
  const uni = Object.fromEntries(['uWxWet', 'uWxSnow', 'uWxDry', 'uWxPuddle', 'uWxLow', 'uWxRain', 'uWxTime'].map((k) => [k, { value: 0 }]));
  patchTerrain(view.terrainMat, uni);
  patchCover(view.propMat, uni, 'prop-wx');
  for (const mat of [soilMaterials().fresh, soilMaterials().dry]) patchCover(mat, uni, 'prop-wx');   // ดินไถในแปลง
  patchCover(view.treeMat, uni, 'sight-fade-wx', { leaf: true });
  patchCover(fieldMaterial(), uni, 'field-wind-wx', { frost: true, hook: WIND_HOOK });   // ต้นข้าว/กล้าในนา : น้ำค้างแข็งหน้าหนาว
  const water = waterMaterial(uni), pr = createPrecip(view.scene), river = { map: null, mesh: null };
  const fl = { scene: view.scene, mat: water, tiles: [], level: new Float32Array(0), target: new Float32Array(0), want: [], vis: -1, map: null, stale: false, mesh: null, lastMin: -1, previewMap: null, previewList: [] };
  let time = 0;
  return {
    update(snap, alpha, dt) {
      time += dt;
      computeChannels(ch, pv && pv.kind ? pv.kind : kindOf(snap.weather), seasonFrac(snap, alpha, pv));
      const g = gustAt(snap, alpha);
      ch.rainfall *= GUST.base + (1 - GUST.base) * g;
      ch.snowfall *= GUST.snowBase + (1 - GUST.snowBase) * g;
      setUniforms(uni, ch, g, time);
      applyLight(view, ch);
      syncRiver(river, view.scene, water, snap.map, ch.river);
      syncFlood(fl, pv, snap, alpha);
      aimPrecip(pr, view, ch, time);
    },
    /** ค่าอากาศของเฟรมล่าสุด (ไว้ตรวจ/ถ่ายภาพ) */
    channels: () => ({ ...ch }),
  };
}

// ====================== กองไฟ (อาคารชนิดพิเศษ : มีเปลว ควัน ประกาย และแสง) ======================
// ดัดแปลงจาก Cinderwatch src/40-fx.js (MIT, Copyright kevintngo) ผ่าน F:/game/pp3/docs/invent/world2/proto/diorama_fx.js · พอร์ตเป็น ES module (three r187) · สุ่มด้วยตัวสุ่มมี seed
/** scale = หน่วยโลกต่อเมตรต้นฉบับ · ring/logs = วงหินและฟืน (หน่วยต้นฉบับ) */
const FIRE = Object.freeze({
  scale: 0.37, seed: 20260501, lightY: 0.42, y: 0.12, size: 0.85, layers: 2, smoke: 3, embers: 1, glow: 1, color: [2, 1.1, 0.4],
  ring: { n: 7, r: 0.78, size: 0.27, color: '#8A8076' }, logs: { n: 4, len: 0.85, r: 0.075, color: '#4A3322' },
  smokeLit: 12, prewarm: 3, prewarmStep: 1 / 30,
});
/** ข้อมูลเปลว/ประกาย/ควันตามต้นฉบับ (diorama_fx_data.js) · cap ลดลงเหลือกองไฟกองเดียว */
const FX = Object.freeze({
  cap: { add: 500, alpha: 160, parts: 220, smokes: 100 },
  flame: { bright: 3.3, heightRatio: 1.55, layerNarrow: 0.28, layerTall: 0.2, layerShift: 0.16, baseDrop: 0.08, flicker: { base: 0.88, amp: 0.12, rate: 8 }, glowSize: 4.2, glowAlpha: 0.2, glowCol: [1, 0.5, 0.16] },
  ember: { rate: [2.2, 5], spread: 0.25, yRange: [0.3, 1.1], vel: [-0.3, 0.3], up: [0.8, 2.0], upSize: 0.3, life: [0.8, 2.0], size: [0.045, 0.085], colR: [1.8, 3.2], colG: [0.7, 1.4], colB: 0.25, drag: 0.25, rise: 0.3, wobPower: 1.4 },
  smoke: { life: [2.5, 4.5], vel: [-0.15, 0.15], up: [0.9, 1.5], size: 0.7, grow: 1.6, col: [0.36, 0.35, 0.37], alpha: 0.6, drag: 0.25, rise: 0.1, wind: [0.12, 0.05], startY: 1.3, spread: 0.2 },
  light: { soft: 3.0 },
});
const LIGHT_FLICKER_SALT = [1, 2];

// ====================== ตัวสุ่มมี seed + noise 1 มิติ ======================
function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const h1 = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
export const n1 = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, s) * (1 - u) + h1(i + 1, s) * u; };
const swapRemove = (a, i) => { a[i] = a[a.length - 1]; a.pop(); };

// ====================== shader ======================
const VERT = `
attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iCol; attribute vec4 iMisc;
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc;
#ifdef LIT
uniform vec3 uLightPos; uniform vec3 uLightCol; uniform vec3 uAmb; uniform float uSoft; uniform float uInvScale2;
#endif
void main(){
  vUv = position.xy; vCol = iCol; vMisc = iMisc;
  vec2 q = position.xy; q.y += iSize.w;
  float c = cos(iSize.z), s = sin(iSize.z); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iSize.xy * 0.5;
  #ifdef LIT
  vec3 d = uLightPos - iPos; vCol.rgb *= uAmb + uLightCol / (dot(d, d) * uInvScale2 + uSoft);
  #endif
  vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += q; gl_Position = projectionMatrix * mv;
}`;
const NOISE = `
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const FRAG_ADD = `
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; uniform float uTime;
${NOISE}
void main(){
  int type = int(vMisc.x + 0.5); float seed = vMisc.y; vec2 p = vUv; float r = length(p);
  vec3 col = vCol.rgb; float a = 0.0;
  if (type == 0) { a = smoothstep(1.0, 0.0, r); a *= a; }
  else if (type == 1) {
    float y = p.y * 0.5 + 0.5, t = uTime * 1.5 + seed * 17.0;
    float n1 = noise(vec2(p.x * 2.6 + seed * 7.0, y * 3.2 - t * 2.3)), n2 = noise(vec2(p.x * 5.5 - seed * 3.0, y * 6.0 - t * 3.9));
    float x = p.x + (n1 - 0.5) * 0.55 * y;
    float w = mix(0.66, 0.02, pow(y, 0.85));
    float body = 1.0 - smoothstep(w * 0.35, w, abs(x));
    float d = body * (1.08 - y) + (n1 * 0.62 + n2 * 0.38 - 0.5) * (0.28 + 0.6 * y) - smoothstep(0.0, 0.07, 0.07 - y) * 0.6;
    a = smoothstep(0.1, 0.16, d);
    col *= mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.56, 0.1), smoothstep(0.26, 0.3, d));
    col = mix(col, vCol.rgb * vec3(1.0, 0.86, 0.42), smoothstep(0.46, 0.52, d));
    col = mix(col, vCol.rgb * vec3(1.15, 1.05, 0.8), smoothstep(0.7, 0.78, d));
  }
  else if (type == 2) { a = pow(max(0.0, 1.0 - r), 2.4); }
  gl_FragColor = vec4(col * a * vCol.a, 1.0);
}`;
const FRAG_ALPHA = `
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc; uniform float uTime;
${NOISE}
void main(){
  float seed = vMisc.y, age = vMisc.z; vec2 p = vUv; float r = length(p);
  float n = noise(p * 1.7 + seed * 9.0 + vec2(0.0, -age * 0.6)) * 0.65 + noise(p * 3.9 + seed * 5.0) * 0.35;
  float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
  a = floor(a * 4.0 + 0.5) / 4.0;
  gl_FragColor = vec4(vCol.rgb * (0.7 + 0.5 * n), a * vCol.a);
}`;

// ====================== batch สไปรต์ instanced ======================
const SIZES = Object.freeze({ iPos: 3, iSize: 4, iCol: 4, iMisc: 4 });

function makeGeometry(cap) {
  const g = new InstancedBufferGeometry(), at = {};
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of Object.entries(SIZES)) {
    at[k] = new InstancedBufferAttribute(new Float32Array(cap * n), n);
    at[k].setUsage(DynamicDrawUsage);
    g.setAttribute(k, at[k]);
  }
  g.instanceCount = 0;
  return { g, at };
}

/** batch : push(x,y,z (ท้องถิ่น เมตรต้นฉบับ), w, h, rot, anchor, r, g, b, a, type, seed, age) · วางที่ origin และคูณ scale ตอนเก็บ */
function makeBatch(cap, lit, uniforms, frame) {
  const { g, at } = makeGeometry(cap);
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: lit ? FRAG_ALPHA : FRAG_ADD, uniforms, defines: lit ? { LIT: 1 } : {},
    transparent: true, depthWrite: false, depthTest: true, blending: lit ? NormalBlending : AdditiveBlending,
  });
  const mesh = new Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = lit ? 3 : 4;
  const b = { n: 0, mesh, begin() { b.n = 0; }, end() { g.instanceCount = b.n; for (const k in at) at[k].needsUpdate = true; } };
  b.push = (x, y, z, w, h, rot, anchor, r, gg, bb, a, type, seed, age) => {
    if (b.n >= cap) return;
    const i = b.n++, k = frame.scale, o = frame.origin;
    at.iPos.array.set([o.x + x * k, o.y + y * k, o.z + z * k], i * 3);
    at.iSize.array.set([w * k, h * k, rot, anchor], i * 4);
    at.iCol.array.set([r, gg, bb, a], i * 4);
    at.iMisc.array.set([type, seed, age, 0], i * 4);
  };
  return b;
}

// ====================== ระบบเปลว/ประกาย/ควัน ======================
function createFx(scene, origin, rng) {
  const rr = (a, b) => a + (b - a) * rng(), frame = { scale: FIRE.scale, origin };
  const uni = {
    uTime: { value: 0 }, uLightPos: { value: new Vector3() }, uLightCol: { value: new Vector3() }, uAmb: { value: new Vector3(0.3, 0.36, 0.55) },
    uSoft: { value: FX.light.soft }, uInvScale2: { value: 1 / (FIRE.scale * FIRE.scale) },
  };
  const add = makeBatch(FX.cap.add, false, { uTime: uni.uTime }, frame), smk = makeBatch(FX.cap.alpha, true, uni, frame);
  scene.add(add.mesh, smk.mesh);
  const flame = { x: 0, y: FIRE.y, z: 0, size: FIRE.size, seed: rng() * 10, acc: rng(), sacc: 0, on: 1 }, parts = [], smokes = [];
  return { rr, rng, uni, add, smk, flames: [flame], parts, smokes, t: 0 };
}

function addEmber(S, f, s) {
  if (S.parts.length > FX.cap.parts) return;
  const e = FX.ember, rr = S.rr, life = rr(...e.life);
  S.parts.push({
    x: f.x + rr(-e.spread, e.spread) * s, y: f.y + s * rr(...e.yRange), z: f.z + rr(-e.spread, e.spread) * s,
    vx: rr(...e.vel), vy: rr(...e.up) * (0.7 + s * e.upSize), vz: rr(...e.vel), life, max: life, size: rr(...e.size),
    r: FIRE.color[0] * rr(...e.colR) / 2, g: FIRE.color[1] * rr(...e.colG) / 2, b: FIRE.color[2] * e.colB / 2, seed: S.rng() * 100,
  });
}

function addSmoke(S, f, s) {
  if (S.smokes.length > FX.cap.smokes) return;
  const m = FX.smoke, rr = S.rr, life = rr(...m.life);
  S.smokes.push({
    x: f.x + rr(-m.spread, m.spread) * s, y: f.y + s * m.startY, z: f.z + rr(-m.spread, m.spread) * s,
    vx: rr(...m.vel), vy: rr(...m.up), vz: rr(...m.vel), life, max: life, size: s * m.size, grow: s * m.grow, seed: S.rng() * 100,
  });
}

function drawFlame(S, f, dt, t) {
  const F = FX.flame, on = f.on, s = f.size * (0.9 + 0.1 * on), fl = F.flicker.base + F.flicker.amp * n1(t * F.flicker.rate + f.seed * 3, f.seed);
  const c = FIRE.color, glowK = S.look.glow;
  for (let k = 0; k < FIRE.layers; k++) {
    const kk = k / FIRE.layers, w = s * (1 - kk * F.layerNarrow) * (0.92 + 0.08 * fl), h = s * (F.heightRatio - kk * F.layerTall) * (0.75 + 0.25 * on);
    const dx = k ? Math.sin(f.seed * 9 + k * 2.1) * s * F.layerShift : 0, dz = k ? Math.cos(f.seed * 5 + k * 1.7) * s * F.layerShift : 0;
    S.add.push(f.x + dx, f.y - s * F.baseDrop, f.z + dz, w, h, 0, 1, c[0] * F.bright, c[1] * F.bright, c[2] * F.bright, on, 1, f.seed + k * 3.7, 0);
  }
  S.add.push(f.x, f.y + s * 0.5, f.z, s * F.glowSize, s * F.glowSize, 0, 0, c[0] * F.glowCol[0], c[1] * F.glowCol[1], c[2] * F.glowCol[2], F.glowAlpha * FIRE.glow * glowK * on * fl, 2, 0, 0);
  f.acc += dt * (FX.ember.rate[0] + FX.ember.rate[1] * s) * FIRE.embers * (f.embers ?? 1) * on;
  while (f.acc >= 1) { f.acc -= 1; addEmber(S, f, s); }
  f.sacc += dt * FIRE.smoke * (f.smoke ?? 1) * on;
  while (f.sacc >= 1) { f.sacc -= 1; addSmoke(S, f, s); }
}

function stepEmbers(S, dt, t) {
  const e = FX.ember, parts = S.parts;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { swapRemove(parts, i); continue; }
    p.vy += e.rise * dt;
    const dr = Math.exp(-e.drag * dt);
    p.vx *= dr; p.vy *= dr; p.vz *= dr;
    p.vx += n1(t * 1.7 + p.seed, p.seed) * dt * e.wobPower; p.vz += n1(t * 1.3 + p.seed * 2, p.seed + 3) * dt * e.wobPower;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = p.life / p.max, fade = Math.min(1, k * 2.5) * (0.7 + 0.3 * Math.sin(t * 30 + p.seed));
    S.add.push(p.x, p.y, p.z, p.size, p.size, 0, 0, p.r, p.g * (0.35 + 0.65 * k), p.b * k, fade, 0, 0, 0);
  }
}

function stepSmokes(S, dt) {
  const m = FX.smoke, smokes = S.smokes;
  for (let i = smokes.length - 1; i >= 0; i--) {
    const p = smokes[i];
    p.life -= dt;
    if (p.life <= 0) { swapRemove(smokes, i); continue; }
    const dr = Math.exp(-m.drag * dt);
    p.vx *= dr; p.vy = p.vy * dr + m.rise * dt; p.vz *= dr;
    p.x += (p.vx + m.wind[0]) * dt; p.y += p.vy * dt; p.z += (p.vz + m.wind[1]) * dt;
    const k = 1 - p.life / p.max, sz = p.size + p.grow * (1 - Math.exp(-k * 3));
    S.smk.push(p.x, p.y, p.z, sz, sz, p.seed, 0, m.col[0], m.col[1], m.col[2], m.alpha * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.3), 0, p.seed, k);
  }
}

/** เดินระบบ dt วินาที · look = ผล view.getLook() (glow/smoke) · level = ความแรงแสงไฟ (ย้อมควัน) */
function stepFx(S, dt, look, level) {
  S.t += dt;
  S.look = look;
  S.uni.uTime.value = S.t;
  S.uni.uAmb.value.fromArray(look.smoke);
  S.uni.uLightCol.value.set(level * 1.0, level * 0.54, level * 0.23).multiplyScalar(FIRE.smokeLit);
  S.add.begin(); S.smk.begin();
  for (const f of S.flames) drawFlame(S, f, dt, S.t);
  stepEmbers(S, dt, S.t);
  stepSmokes(S, dt);
  S.add.end(); S.smk.end();
}

// ====================== วงหิน + ฟืน ======================
/** รวม geometry หลายชิ้น (matrix + สี) เป็นก้อนเดียว สีต่อจุด · ใช้กับ propMat (vertexColors) */
function mergeColored(list) {
  const pos = [], col = [], v = new Vector3();
  for (const { geo, m, color } of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Color(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

function ringParts(k) {
  const R = FIRE.ring, parts = [], q = new Quaternion(), e = new Euler(), one = new Vector3();
  for (let i = 0; i < R.n; i++) {
    const a = (i / R.n) * Math.PI * 2, sz = R.size * k * (0.9 + 0.2 * Math.sin(i * 12.9));
    const m = new Matrix4().compose(new Vector3(Math.cos(a) * R.r * k, sz * 0.55, Math.sin(a) * R.r * k), q.setFromEuler(e.set(i * 0.7, i * 1.9, i * 0.4)), one.set(1.15, 0.8, 1));
    parts.push({ geo: new DodecahedronGeometry(sz, 0), m, color: R.color });
  }
  return parts;
}

function logParts(k) {
  const L = FIRE.logs, parts = [], q = new Quaternion(), e = new Euler(), one = new Vector3(1, 1, 1);
  for (let i = 0; i < L.n; i++) {
    const a = (i / L.n) * Math.PI * 2 + 0.4, len = L.len * k;
    const m = new Matrix4().compose(new Vector3(Math.cos(a) * len * 0.28, len * 0.22, Math.sin(a) * len * 0.28), q.setFromEuler(e.set(0, -a, 1.0)), one);
    parts.push({ geo: new CylinderGeometry(L.r * k, L.r * k, len, 5), m, color: L.color });
  }
  return parts;
}

// ====================== กองไฟ ======================
/** สร้างกองไฟที่ spot ลง scene · base: false ใช้วงหินกับฟืนที่ปั้นไว้ในโมเดลแคมป์ */
export function createCampfire(view, spot, opts = {}) {
  const rng = makeRng(FIRE.seed), origin = new Vector3(spot.x, spot.y, spot.z), scene = view.scene, k = FIRE.scale;
  const base = opts.base === false ? null : new Mesh(mergeColored([...ringParts(k), ...logParts(k)]), view.propMat);
  if (base) {
    base.position.copy(origin);
    base.castShadow = base.receiveShadow = true;
    scene.add(base);
  }
  const L = view.fireLight, light = new PointLight(L.color, 0, L.dist, L.decay);
  light.position.set(spot.x, spot.y + FIRE.lightY, spot.z);
  scene.add(light);
  const S = createFx(scene, origin, rng);
  const parts = [base, light, S.add.mesh, S.smk.mesh].filter(Boolean);
  S.look = view.getLook();
  const lightAt = (look, t) => look.fire * (L.flicker[0] + L.flicker[1] * n1(t * L.flicker[2], LIGHT_FLICKER_SALT[0]) + L.flicker[3] * n1(t * L.flicker[4], LIGHT_FLICKER_SALT[1]));
  function update(dt, look) {
    const level = lightAt(look, S.t + dt);
    light.intensity = level * L.intensity;
    S.uni.uLightPos.value.copy(light.position);
    stepFx(S, dt, look, level);
  }
  function prewarm(look) { for (let t = 0; t < FIRE.prewarm; t += FIRE.prewarmStep) update(FIRE.prewarmStep, look); }
  function dispose() {
    scene.remove(...parts);
    base?.geometry.dispose();
    for (const { mesh } of [S.add, S.smk]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { update, prewarm, dispose, base, light, parts, spot, counts: () => ({ parts: S.parts.length, smokes: S.smokes.length }) };
}

// ====================== เปลวเล็กหลายจุด (คบเพลิงของคน · ไฟริมทาง) ======================
/** เปลวแบบเดียวกับกองไฟ วาดรวมเป็นชุดเดียวทั้งฉาก : put(key, x, y, z, size) ทุกเฟรมที่จุดนั้นติดไฟ (โลก · size = ความกว้างเปลว) แล้ว update(dt, look)
 *  จุดที่เฟรมนั้นไม่ได้ put = ดับ · ไม่มีควัน ประกายน้อย ไม่มี PointLight (แสงพื้นเป็นงานของผู้เรียก) */
const SMALL_FLAME = Object.freeze({ seedSalt: 7, embers: 0.25, smoke: 0 });
export function createFlames(view) {
  const S = createFx(view.scene, new Vector3(), makeRng(FIRE.seed + SMALL_FLAME.seedSalt)), live = new Map(), k = FIRE.scale;
  function put(key, x, y, z, size) {
    let f = live.get(key);
    if (!f) { f = { seed: S.rng() * 10, acc: S.rng(), sacc: 0, on: 1, embers: SMALL_FLAME.embers, smoke: SMALL_FLAME.smoke }; live.set(key, f); }
    Object.assign(f, { x: x / k, y: y / k, z: z / k, size: size / k, seen: true });
  }
  function update(dt, look) {
    for (const [key, f] of live) if (!f.seen) live.delete(key);
    S.flames = [...live.values()];
    stepFx(S, dt, look, 0);
    for (const f of S.flames) f.seen = false;
  }
  return { put, update, count: () => live.size };
}
