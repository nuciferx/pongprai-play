// entities.js — สิ่งบนแผนที่ : คนตาม snapshot.people · อาคารตาม snapshot.sites · ต้นไม้ หิน ภูเขา (ชั้นแคชตาม rev.nature) · ดินถาง · แปลงปลูก · สัตว์ในคอก · ควันไฟ · แสงกลางวันกลางคืน · อากาศ
// ตำแหน่งต่อเนื่องใช้พิกัด plan ของ isoMap (1 หน่วย = ระยะระหว่างจุดกลางช่องติดกัน) · อ่าน snapshot อย่างเดียว ไม่เขียนโลก
// ค่าคงที่ภาพอ่านจาก isoMap.js (ใช้ตอนเรียกฟังก์ชันเท่านั้น เพราะ import วนกัน)
import {
  VIEW, FOLK, SCATTER, SITE_SPRITE, SITE_SPRITE_DEFAULT, WEATHER, SEASON_TINT, WEATHER_TINT, FLOOD_VIEW, NIGHT, FIRE_GLOW, SNOW, VILLAGER,
  POSE_FRAMES, villagerColumns, mixHex, tileHash, project, surfaceLevel, GROUND_VIEW, FARM_VIEW, HERD_VIEW, SMOKE, DEAD_FIRE, CREATURE_VIEW,
} from './isoMap.js';
import { createSvgLoader, baseArt, artKey, rasterPath, hasRaster, VILLAGER_SHEET2_PATH } from './svgLoader.js';
import { S3 } from '../sim/map.js';

const PERSON_DEPTH = 0.02, SITE_DEPTH = 0.01;
const FIRE_LIFT = 10;
/** พื้นที่กดโดนคนบนแผนที่ (หน่วยพิกัดโลก รอบเท้า) : ครึ่งกว้าง · สูงขึ้นไป · ต่ำลงมา */
const PERSON_HIT = Object.freeze({ w: 8, up: 24, down: 4 });
const HERD_DEPTH = 0.015, TWO_PI = Math.PI * 2;
/** ของบนบ่าในแผ่น 1 (ผู้ใหญ่เท่านั้น) · ชนิดอื่นหรือวัยอื่นใช้ท่าแบกในแผ่น 2 (หิน = carry_stone นอกนั้น carry_sack) */
const CARRY_POSE = Object.freeze({ wood: 'log', pottery: 'pot' });
const CARRY_POSE2 = Object.freeze({ stone: 'carry_stone' }), CARRY_POSE2_DEFAULT = 'carry_sack';
/** ท่า work:<task> ที่มีภาพ (แผ่น 2) · งานอื่นยืนเฉย ๆ */
const WORK_POSE2 = Object.freeze({ 'work:build': 'hammer', 'work:clear': 'hoe' });
/** แผ่น 2 : คอลัมน์ของกลุ่ม g = g × groupCols + [เริ่ม, จำนวนเฟรม] ของท่า · กลุ่ม = (วัย × 2) + (หันหลัง ? 1 : 0) ตามลำดับ ageOrder */
const SHEET2 = Object.freeze({
  groupCols: 19, ageOrder: Object.freeze(['adult', 'elder', 'child']), workFps: 2.5,
  poses: Object.freeze({ carry_sack: [0, 4], carry_stone: [4, 4], hammer: [8, 2], hoe: [10, 2] }),
});

/** ภาพไซต์ก่อสร้างตามขั้น (DESIGN 11) : ชุดกลางของแต่ละขั้น · framing/finishing ใช้ภาพของอาคารถ้ามีไฟล์ */
const STAGE_SITE_KEY = Object.freeze({ planned: 'site-stakes', clearing: 'site-cleared', scaffold: 'site-scaffold' });
/** กองวัสดุข้างอาคาร : ระดับภาพ = ceil(จำนวน ÷ step) ไม่เกิน levels · ที่วางต่อชนิด (หน่วย plan จากกลางช่อง) */
const PILE = Object.freeze({ step: 2, levels: 3, scale: 0.6, at: Object.freeze({ wood: [-0.34, 0.16], clay: [0.34, 0.16], stone: [0, 0.34] }) });

/** ชั้นเลือกช่องวางอาคาร (ui/buildMenu.js เป็นผู้เขียนคนเดียวผ่าน setPlaceOverlay) */
const PLACE = Object.freeze({ ok: 'rgba(154,209,139,0.38)', no: 'rgba(245,140,115,0.16)', cur: 'rgba(232,197,132,0.72)', ring: 'rgba(246,210,122,0.9)', dash: [8, 6], ringWidth: 2, inset: 0.92 });
const place = { mask: null, sel: -1, radii: [] };

// ====================== ตัวช่วยตำแหน่ง ======================
const lerp = (a, b, k) => a + (b - a) * k;

function propAt(t, ox, oy, scale, kind) {
  const p = project(t.px + ox, t.py + oy, surfaceLevel(t));
  return { depth: t.py + oy, sx: p.sx, sy: p.sy, scale, kind };
}

/** ต้นไม้ตัวที่ i ของช่อง : ตำแหน่งคงที่ตาม hash ของพิกัด (ต้นที่ถูกตัดคือต้นท้าย ๆ) */
function treeAt(t, i) {
  const sp = SCATTER.treeSpread;
  const k = SCATTER.treeScaleMin + tileHash(t.x, t.y, 30 + i) * (SCATTER.treeScaleMax - SCATTER.treeScaleMin);
  return propAt(t, (tileHash(t.x, t.y, 10 + i) - 0.5) * 2 * sp, (tileHash(t.x, t.y, 20 + i) - 0.5) * 2 * sp, k, 'tree');
}

/** คีย์ภาพของอาคารตามขั้น : planned หมุด · clearing ดินถางแล้ว · framing โครง · finishing หลังคา · done ตัวจริง (ไม่มีไฟล์ → ถอยไปขั้นก่อนหน้า → นั่งร้านกลาง) */
export function stageKey(base, stage) {
  if (stage === 'done') return base;
  if (STAGE_SITE_KEY[stage]) return STAGE_SITE_KEY[stage];
  const frame = `${base}-frame`, roof = `${base}-roof`;
  if (stage === 'finishing' && hasRaster(roof)) return roof;
  return hasRaster(frame) ? frame : STAGE_SITE_KEY.scaffold;
}

/** กองวัสดุของ site ที่ยังสร้างไม่เสร็จ : หนึ่งกองต่อชนิดที่มีใน stock (ไม้ ดิน หิน) */
function pileItems(site, t, out) {
  for (const [res, [ox, oy]] of Object.entries(PILE.at)) {
    const n = site.stock[res] || 0;
    if (n <= 0) continue;
    const p = project(t.px + ox, t.py + oy, surfaceLevel(t));
    out.push({ depth: t.py + oy + SITE_DEPTH, sx: p.sx, sy: p.sy, scale: PILE.scale, key: `pile-${res}-${Math.min(PILE.levels, Math.ceil(n / PILE.step))}`, kind: 'site' });
  }
}

function siteItems(site, map, out) {
  const t = map.tiles[site.tile], def = SITE_SPRITE[site.type] || SITE_SPRITE_DEFAULT, p = project(t.px, t.py, surfaceLevel(t));
  out.push({ depth: t.py + SITE_DEPTH, sx: p.sx, sy: p.sy, scale: def.scale, key: stageKey(def.key, site.stage), kind: 'site', lit: site.lit });
  if (site.stage !== 'done') pileItems(site, t, out);
}

// ====================== ชั้นเลือกช่องวาง ======================
/** ตั้งชั้นไฮไลต์ : { mask: Uint8Array|null (1 = วางได้) · sel: idx ช่องที่เลือก (-1 = ไม่มี) · radii: รัศมีเป็นจำนวนช่อง } · ล้างด้วย setPlaceOverlay({}) */
export function setPlaceOverlay(o = {}) {
  place.mask = o.mask || null;
  place.sel = o.sel === undefined ? -1 : o.sel;
  place.radii = o.radii || [];
}

const HEX_OFF = Array.from({ length: 6 }, (_, i) => {
  const a = ((60 * i - 30) * Math.PI) / 180;
  return [Math.cos(a) / S3, Math.sin(a) / S3];
});

function hexPath(ctx, t, k) {
  const lv = surfaceLevel(t);
  HEX_OFF.forEach(([dx, dy], i) => {
    const q = project(t.px + dx * k, t.py + dy * k, lv);
    if (i) ctx.lineTo(q.sx, q.sy); else ctx.moveTo(q.sx, q.sy);
  });
  ctx.closePath();
}

function fillHex(ctx, t, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  hexPath(ctx, t, PLACE.inset);
  ctx.fill();
}

function ringAround(ctx, t) {
  const c = project(t.px, t.py, surfaceLevel(t));
  ctx.strokeStyle = PLACE.ring;
  ctx.lineWidth = PLACE.ringWidth;
  ctx.setLineDash(PLACE.dash);
  for (const r of place.radii) {
    ctx.beginPath();
    ctx.ellipse(c.sx, c.sy, project(r + 0.5, 0).sx, project(0, r + 0.5).sy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** ช่องเขียว/แดงตามมาสก์ (เฉพาะช่องที่เห็นและอยู่ในจอ) + ช่องที่เลือกสีทอง + วงรัศมี */
function drawPlaceOverlay(ctx, map, vis, rect) {
  if (!place.mask) return;
  for (const t of map.tiles) {
    if (vis[t.idx] !== 1 || t.idx === place.sel || !inScreen(t, rect)) continue;
    fillHex(ctx, t, place.mask[t.idx] ? PLACE.ok : PLACE.no);
  }
  if (place.sel < 0) return;
  fillHex(ctx, map.tiles[place.sel], PLACE.cur);
  ringAround(ctx, map.tiles[place.sel]);
}
const inScreen = (t, r) => !!r && t.sx >= r.x0 && t.sx <= r.x1 && t.sy >= r.y0 && t.sy <= r.y1 + 24;

// ====================== คน ======================
/** ท่าในแผ่นภาพจาก pose ของ sim : { sheet: 1|2, pose } · เดินถือของ = log/pot (แผ่น 1) หรือแบก (แผ่น 2) · work:build = hammer · work:clear = hoe · อื่น ๆ ยืน */
function sheetPose(person, has) {
  if (person.pose === 'walk' && person.carry) {
    const own = CARRY_POSE[person.carry.res];
    if (own && has('front', own)) return { sheet: 1, pose: own };
    return { sheet: 2, pose: CARRY_POSE2[person.carry.res] || CARRY_POSE2_DEFAULT };
  }
  if (WORK_POSE2[person.pose]) return { sheet: 2, pose: WORK_POSE2[person.pose] };
  if (person.pose === 'walk') return { sheet: 1, pose: 'walk' };
  return { sheet: 1, pose: person.pose === 'sit' ? 'sit' : 'stand' };
}

/** คอลัมน์แรกของแต่ละ วัย|ทิศ|ท่า ในแผ่น · สร้างตอนใช้ครั้งแรก เพราะ import วนกับ isoMap.js */
const sheetCols = (() => {
  let table = null;
  return () => table || (table = villagerColumns().reduce((m, c, i) => { const k = `${c.age}|${c.facing}|${c.pose}`; if (!(k in m)) m[k] = i; return m; }, {}));
})();

/** ช่องในแผ่นของคนหนึ่งคน : วัย ทิศหน้า/หลัง ท่า (ท่าที่วัยนั้นไม่มีด้านนั้นใช้ท่าด้านหน้า หรือยืน) · แถวผิว × เสื้อจาก look */
function villagerCell(rec, person) {
  const cols = sheetCols(), has = (facing, pose) => `${person.kind}|${facing}|${pose}` in cols;
  const want = sheetPose(person, has), row = rowOf(person);
  if (want.sheet === 2) {
    const [start, n] = SHEET2.poses[want.pose], g = SHEET2.ageOrder.indexOf(person.kind) * 2 + (rec.back ? 1 : 0);
    const fps = person.pose === 'walk' ? FOLK.stepFps : SHEET2.workFps;
    return { sheet: 2, col: g * SHEET2.groupCols + start + (Math.floor(rec.phase * fps) % n), row };
  }
  const facing = rec.back && has('back', want.pose) ? 'back' : 'front';
  const pose = has(facing, want.pose) ? want.pose : has(facing, 'stand') ? 'stand' : 'walk';
  const n = POSE_FRAMES[pose] || 1, frame = n > 1 ? Math.floor(rec.phase * FOLK.stepFps) % n : 0;
  return { sheet: 1, col: cols[`${person.kind}|${facing}|${pose}`] + frame, row };
}

/** แถวในแผ่น = ผิว × เสื้อ จาก look */
const rowOf = (person) => (person.look % VILLAGER.skin.length) * VILLAGER.cloth.length + (Math.floor(person.look / VILLAGER.skin.length) % VILLAGER.cloth.length);

function drawVillager(ctx, it, sheets) {
  const { person: p, rec } = it, k = p.kind === 'child' ? FOLK.childK : p.kind === 'elder' ? FOLK.elderK : 1;
  ctx.fillStyle = VILLAGER.shadow;
  ctx.beginPath();
  ctx.ellipse(it.sx, it.sy, 4 * k, 1.8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  const S = VILLAGER.sheet, cell = villagerCell(rec, p), { col, row } = cell, s = S.scale * (p.kind === 'elder' ? k : 1);
  const sheet = sheets[cell.sheet - 1];
  if (!sheet) return;
  ctx.save();
  ctx.translate(it.sx, it.sy);
  if (rec.left) ctx.scale(-1, 1);
  ctx.drawImage(sheet, col * S.cell[0], row * S.cell[1], S.cell[0], S.cell[1], -S.foot[0] * s, -S.foot[1] * s, S.cell[0] * s, S.cell[1] * s);
  ctx.restore();
}

// ====================== สัตว์ป่า คนป่า โจร (ตาม snapshot.animals) ======================
const POSE_WALK = 'walk', POSE_FIGHT = 'fight';

/** ช่องในแผ่นของสัตว์ป่า : เดิน/ยืน ด้านหน้า (ซ้ายล่าง) หรือหลัง (ขวาบน) · flip = กลับด้านให้หันตามทางที่เดิน */
function wildCell(c, rec) {
  const V = CREATURE_VIEW.animals, side = rec.back ? 1 : 0;
  const col = c.pose === POSE_WALK ? V.walk[side] + (Math.floor(rec.phase * V.fps) % V.frames) : V.standCol[side];
  return { col, row: V.rows[c.type], flip: rec.back ? rec.left : !rec.left };
}

/** ช่องในแผ่นของคนนอก : ท่า เดิน | ยืน | ฟัน · ด้านหน้า/หลังตามทางที่เดิน · แถวคนป่า/โจรตาม look */
function outsiderCell(c, rec) {
  const V = CREATURE_VIEW.outsiders, set = rec.back ? V.back : V.front, pose = c.pose === POSE_WALK || c.pose === POSE_FIGHT ? c.pose : 'stand';
  const frame = V.frames[pose] > 1 ? Math.floor(rec.phase * V.fps[pose]) % V.frames[pose] : 0;
  return { col: set[pose] + frame, row: V.rows[c.type] + (c.look % V.looks), flip: rec.left };
}

/** คนป่าเป็นศัตรูอยู่ไหม (app.js ตั้งจาก summary.threats · snapshot ไม่บอกความสัมพันธ์) */
let tribeHostile = false;
export function setHostileTribe(on) { tribeHostile = !!on; }
const isHostile = (c) => c.type !== 'tribe' || tribeHostile;

/** วงแดงจางใต้เท้าศัตรู : แยกคนป่า/โจรตัวเล็กมืดออกจากชาวบ้าน */
function hostileRing(ctx, it) {
  const R = CREATURE_VIEW.hostileRing;
  ctx.beginPath();
  ctx.ellipse(it.sx, it.sy, R.rx, R.ry, 0, 0, TWO_PI);
  ctx.fillStyle = R.fill;
  ctx.fill();
  ctx.strokeStyle = R.edge;
  ctx.lineWidth = 1.3;
  ctx.stroke();
}

function drawCreature(ctx, it, sheets) {
  const { creature: c, rec } = it, V = CREATURE_VIEW, kind = V.sheetOf[c.type], S = V[kind], sheet = sheets[kind];
  if (!sheet) return;
  const cell = kind === 'animals' ? wildCell(c, rec) : outsiderCell(c, rec), s = S.scale;
  if (isHostile(c)) hostileRing(ctx, it);
  ctx.fillStyle = V.shadowColor;
  ctx.beginPath();
  ctx.ellipse(it.sx, it.sy, S.shadow[0], S.shadow[1], 0, 0, TWO_PI);
  ctx.fill();
  ctx.save();
  ctx.translate(it.sx, it.sy);
  if (cell.flip) ctx.scale(-1, 1);
  ctx.drawImage(sheet, cell.col * S.cell[0], cell.row * S.cell[1], S.cell[0], S.cell[1], -S.foot[0] * s, -S.foot[1] * s, S.cell[0] * s, S.cell[1] * s);
  ctx.restore();
}

// ====================== ดินถาง · แปลงปลูก · สัตว์ · ควัน ======================
/** พื้นดินของช่องที่ถางแล้ว (เฉพาะช่องในจอ) : หกเหลี่ยมสีดิน + จุดดินหยาบตาม hash ของช่อง */
function drawCleared(ctx, tiles, rect) {
  const G = GROUND_VIEW;
  for (const t of tiles) {
    if (!inScreen(t, rect)) continue;
    ctx.fillStyle = G.soil;
    ctx.beginPath();
    hexPath(ctx, t, G.inset);
    ctx.fill();
    ctx.fillStyle = G.soilDark;
    for (let i = 0; i < G.specks; i++) {
      const q = project(t.px + (tileHash(t.x, t.y, 40 + i) - 0.5) * 0.7, t.py + (tileHash(t.x, t.y, 50 + i) - 0.5) * 0.7, surfaceLevel(t));
      ctx.beginPath();
      ctx.ellipse(q.sx, q.sy, G.speckRx, G.speckRy, 0, 0, TWO_PI);
      ctx.fill();
    }
  }
}

/** นาหว่าน (มี sow) : ไม่วาดร่องแถว วาดกอเล็ก ๆ ตามจุดที่หว่าน · สีเขียวอ่อนเมื่อยังเล็ก → เหลืองทองเมื่อ grow = 1 หรือ crop สุก */
function drawSowDots(ctx, t, crop, sow, lv) {
  const F = FARM_VIEW, g = crop === F.ripeCrop ? 1 : sow.grow, k = F.sowMinScale + (1 - F.sowMinScale) * g;
  ctx.fillStyle = mixHex(F.sprout, F.ripe, g);
  for (const [ox, oy, size] of sow.spots) {
    const q = project(t.px + ox, t.py + oy, lv), r = F.sowDot * size * k;
    ctx.beginPath();
    ctx.ellipse(q.sx, q.sy - r, r, r * 1.4, 0, 0, TWO_PI);
    ctx.fill();
  }
}

/** แปลงปลูก : ผืนโคลนวงรีขอบไม่เรียบ (ไม่มีกรอบ/คันนา/ร่อง) + กอข้าวที่หว่าน · ขอบแต่ละช่องต่างกันตามเฟสจาก idx */
function drawFarm(ctx, t, crop, sow) {
  const F = FARM_VIEW, lv = surfaceLevel(t), phase = tileHash(t.idx, 7, F.salt) * TWO_PI;
  const pts = Array.from({ length: F.points }, (_, i) => {
    const a = (i / F.points) * TWO_PI, r = F.radius * (1 + F.waves.reduce((sum, [k, amp], j) => sum + amp * Math.sin(k * a + phase * (j + 1) + j), 0));
    return project(t.px + Math.cos(a) * r, t.py + Math.sin(a) * r, lv);
  });
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.sx, q.sy) : ctx.moveTo(q.sx, q.sy)));
  ctx.closePath();
  ctx.fillStyle = F.mud;
  ctx.fill();
  if (sow) drawSowDots(ctx, t, crop, sow, lv);
}

/** สัตว์ในคอก : หมู/แพะสลับกัน ยืนเฟรมเดียว ตัวละจุดคงที่ ขยับขึ้นลงเล็กน้อยคนละจังหวะ */
function drawHerd(ctx, herd, sheet, time) {
  const H = HERD_VIEW, [cw, ch] = H.cell, lv = surfaceLevel(herd.t), n = Math.min(herd.n, H.spots.length);
  for (let i = 0; i < n; i++) {
    const [ox, oy] = H.spots[i], q = project(herd.t.px + ox, herd.t.py + oy, lv), row = H.rows[i % H.rows.length];
    const bob = Math.abs(Math.sin(time * H.bobHz * TWO_PI * 0.5 + herd.id + i * 1.7)) * H.bobPx, s = H.scale;
    ctx.save();
    ctx.translate(q.sx, q.sy - bob);
    if (i % 2) ctx.scale(-1, 1);
    ctx.drawImage(sheet, H.standCol * cw, row * ch, cw, ch, -H.foot[0] * s, -H.foot[1] * s, cw * s, ch * s);
    ctx.restore();
  }
}

/** ควันของกองไฟที่ติดอยู่ : ก้อนกลมลอยขึ้น ขยายและจางหาย เลื่อนตามลมเล็กน้อย */
function drawSmoke(ctx, fires, time) {
  for (const f of fires) {
    for (let i = 0; i < SMOKE.puffs; i++) {
      const ph = (time * SMOKE.hz + i / SMOKE.puffs) % 1, fade = Math.min(1, ph * 5) * (1 - ph);
      ctx.fillStyle = `rgba(${SMOKE.rgb},${(SMOKE.alpha * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.sx + ph * SMOKE.drift + Math.sin(ph * 6 + i * 2.1) * SMOKE.sway, f.sy - SMOKE.lift - ph * SMOKE.rise, SMOKE.rMin + (SMOKE.rMax - SMOKE.rMin) * ph, 0, TWO_PI);
      ctx.fill();
    }
  }
}

/** กองไฟดับ : ตัดกรอบเปลวไฟออกจากภาพ แล้ววาดเถ้าและท่อนไม้ไหม้ดำแทน · size = ความกว้างภาพ (px) */
function drawDeadFire(ctx, img, x, y, size) {
  const D = DEAD_FIRE, u = size / 256;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  D.flame.forEach(([fx, fy], i) => (i ? ctx.lineTo(x + fx * u, y + fy * u) : ctx.moveTo(x + fx * u, y + fy * u)));
  ctx.closePath();
  ctx.clip('evenodd');
  ctx.drawImage(img, x, y, size, size);
  ctx.restore();
  ctx.fillStyle = D.haze;
  ctx.beginPath();
  D.flame.forEach(([fx, fy], i) => (i ? ctx.lineTo(x + fx * u, y + fy * u) : ctx.moveTo(x + fx * u, y + fy * u)));
  ctx.fill();
  ctx.fillStyle = D.ash;
  ctx.strokeStyle = D.ashEdge;
  ctx.lineWidth = u * 2;
  ctx.beginPath();
  ctx.ellipse(x + D.cx * u, y + D.cy * u, D.rx * u, D.ry * u, 0, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = D.char;
  ctx.lineWidth = u * 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + (D.cx - 22) * u, y + (D.cy + 4) * u);
  ctx.lineTo(x + (D.cx + 20) * u, y + (D.cy - 5) * u);
  ctx.moveTo(x + (D.cx - 18) * u, y + (D.cy - 5) * u);
  ctx.lineTo(x + (D.cx + 22) * u, y + (D.cy + 5) * u);
  ctx.stroke();
}

// ====================== แสงและอากาศ ======================
function tintScreen(ctx, w, h, pair, strength = 1) {
  if (!pair || strength <= 0) return;
  ctx.globalAlpha = pair[1] * strength;
  ctx.fillStyle = pair[0];
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
}

/** ชั้นสีกลางคืน : light 1 = ไม่ทับ · light 0 = มืดสุด (ไม่แตะแคชพื้น) */
function nightLayer(ctx, w, h, light) {
  const dark = 1 - light;
  if (dark <= 0) return;
  tintScreen(ctx, w, h, [mixHex(NIGHT.dark, NIGHT.dusk, light), NIGHT.maxAlpha * Math.pow(dark, NIGHT.curve)]);
}

function fireGlow(ctx, fire, zoom, season, time, light) {
  const flick = 1 + Math.sin(time * 7.3) * WEATHER.flicker + Math.sin(time * 3.1) * WEATHER.flicker * 0.5;
  const r = (season === 'winter' ? WEATHER.fireRadiusWinter : WEATHER.fireRadius) * zoom * flick;
  const a = (FIRE_GLOW.alpha[season] || FIRE_GLOW.alpha.spring) * (1 - FIRE_GLOW.nightBoost * light);
  const g = ctx.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, r);
  g.addColorStop(0, `rgba(${FIRE_GLOW.rgb},${a})`);
  g.addColorStop(0.45, FIRE_GLOW.mid);
  g.addColorStop(1, FIRE_GLOW.edge);
  ctx.fillStyle = g;
  ctx.fillRect(fire.x - r, fire.y - r, r * 2, r * 2);
}

function snowfall(ctx, w, h, time, strength = 1) {
  ctx.fillStyle = SNOW;
  ctx.globalAlpha = 0.85 * strength;
  for (let i = 0; i < WEATHER.snowCount; i++) {
    const sp = 0.6 + tileHash(i, 7, 3) * 0.8;
    const x = (((tileHash(i, 1, 5) * w + Math.sin(time * 0.7 + i) * WEATHER.snowDrift) % w) + w) % w;
    const y = (tileHash(i, 2, 9) * h + time * WEATHER.snowSpeed * sp) % h;
    ctx.fillRect(x, y, WEATHER.snowSize * sp, WEATHER.snowSize * sp);
  }
  ctx.globalAlpha = 1;
}

function rainfall(ctx, w, h, time, strength = 1) {
  ctx.strokeStyle = WEATHER.rainColor;
  ctx.globalAlpha = strength;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < WEATHER.rainCount; i++) {
    const x = tileHash(i, 3, 5) * w, y = (tileHash(i, 4, 9) * h + time * WEATHER.rainSpeed) % h;
    ctx.moveTo(x, y);
    ctx.lineTo(x - WEATHER.rainSlant, y + WEATHER.rainLen);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** อากาศของฤดูหนึ่ง (ใช้ไล่เฟดจากฤดูก่อนหน้า) */
const flagsOf = (season) => ({ rain: season === 'rain', snow: season === 'winter', drought: season === 'summer' });

/** น้ำท่วมช่อง : สีน้ำทับหน้าบนช่อง + ขอบสว่าง + คลื่นเล็กขยับตามเวลา · เฉพาะช่องที่เห็นและอยู่ในจอ · วาดก่อนอาคารและคน */
function drawFlood(ctx, map, snap, rect, time) {
  const F = FLOOD_VIEW;
  for (const idx of snap.weather.flooded) {
    const t = map.tiles[idx];
    if (snap.vis[idx] !== 1 || !inScreen(t, rect)) continue;
    ctx.beginPath();
    hexPath(ctx, t, F.inset);
    ctx.fillStyle = F.fill;
    ctx.fill();
    ctx.strokeStyle = F.edge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    floodWaves(ctx, t, time);
  }
}

function floodWaves(ctx, t, time) {
  const F = FLOOD_VIEW, base = project(t.px, t.py, surfaceLevel(t));
  ctx.strokeStyle = F.wave;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < F.waves; i++) {
    const ox = (tileHash(t.x, t.y, 200 + i) - 0.5) * 24, oy = (i - 1) * 9 + Math.sin(time * F.waveHz * TWO_PI + i + t.x) * 1.5;
    ctx.beginPath();
    ctx.moveTo(base.sx + ox - F.waveW, base.sy + oy);
    ctx.quadraticCurveTo(base.sx + ox, base.sy + oy - 3, base.sx + ox + F.waveW, base.sy + oy);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

// ====================== ตัวจัดการ ======================
/** สร้างตัวจัดการสิ่งบนแผนที่ (หนึ่งตัวต่อ view) */
export function createEntities() {
  const loader = createSvgLoader();
  const st = { people: new Map(), creatures: new Map(), frac: 0, map: null, sites: [], tick: -1, time: 0, nat: null, items: [], rect: null };

  /** เก็บตำแหน่งเป้าของคน/สัตว์ต่อ tick (ใน store) : prev → cur แล้วเกลี่ยด้วยเศษ tick · ทิศหน้า/หลังตามทางที่เดินล่าสุด · moving = เดินเฟรมต่อ */
  function trackActor(store, map, p, snap, dt, moving) {
    const a = map.tiles[p.at], b = map.tiles[p.to];
    const spread = FOLK.spread, ox = (tileHash(p.id, 1, 7) - 0.5) * spread, oy = (tileHash(p.id, 2, 7) - 0.5) * spread;
    const cur = { x: lerp(a.px, b.px, p.t) + ox, y: lerp(a.py, b.py, p.t) + oy };
    let rec = store.get(p.id);
    if (!rec) { rec = { prev: cur, cur, tick: snap.tick, phase: 0, left: false, back: false }; store.set(p.id, rec); }
    if (rec.tick !== snap.tick) {
      rec.prev = rec.cur;
      rec.cur = cur;
      rec.tick = snap.tick;
      const dx = cur.x - rec.prev.x, dy = cur.y - rec.prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 1e-4) { rec.left = dx < 0; rec.back = dy < -1e-4; }
    } else {
      rec.cur = cur;
    }
    if (moving) rec.phase += dt;
    return rec;
  }
  const trackPerson = (map, p, snap, dt) => trackActor(st.people, map, p, snap, dt, p.pose === 'walk' || p.pose in WORK_POSE2);
  const trackCreature = (map, c, snap, dt) => trackActor(st.creatures, map, c, snap, dt, c.pose === POSE_WALK || c.pose === POSE_FIGHT);

  function update(snap, map, frac, dt) {
    st.map = map;
    st.time += dt;
    st.frac = frac;
    st.snap = snap;
    const live = new Set();
    for (const p of snap.people) { trackPerson(map, p, snap, dt); live.add(p.id); }
    for (const id of st.people.keys()) if (!live.has(id)) st.people.delete(id);
    const liveCreatures = new Set();
    for (const c of snap.animals) { trackCreature(map, c, snap, dt); liveCreatures.add(c.id); }
    for (const id of st.creatures.keys()) if (!liveCreatures.has(id)) st.creatures.delete(id);
  }

  const inRect = (sx, sy, r) => sx >= r.x0 && sx <= r.x1 && sy >= r.y0 && sy <= r.y1 + 24;

  /** ชั้นแคชของประกอบฉาก : ต้นไม้ หิน ภูเขา (ทุกช่องที่เห็น) + ช่องดินถาง · สร้างใหม่เฉพาะเมื่อ seed / rev.nature / rev.vis เปลี่ยน */
  function natureLayer(snap, map) {
    const key = `${snap.seed}|${snap.rev.nature}|${snap.rev.vis}`;
    if (st.nat && st.nat.key === key) return st.nat;
    const props = [], bare = [];
    for (const t of map.tiles) {
      if (snap.vis[t.idx] !== 1) continue;
      for (let i = 0; i < snap.trees[t.idx]; i++) props.push(treeAt(t, i));
      if (snap.rocks[t.idx]) props.push(propAt(t, 0.2, -0.1, SCATTER.rockScale, 'rock'));
      if (t.type === 'peak') props.push(propAt(t, 0, 0, SCATTER.peakScale, 'peak'));
      if (snap.cover[t.idx] === GROUND_VIEW.coverBare && t.type !== 'stream') bare.push(t);
    }
    st.nat = { key, props, bare };
    return st.nat;
  }

  function collectNature(snap, map, rect, out) {
    for (const it of natureLayer(snap, map).props) if (inRect(it.sx, it.sy, rect)) out.push(it);
  }

  function collectPeople(snap, map, rect, out) {
    for (const p of snap.people) {
      if (p.inside) continue;
      const rec = st.people.get(p.id), x = lerp(rec.prev.x, rec.cur.x, st.frac), y = lerp(rec.prev.y, rec.cur.y, st.frac);
      const tile = map.tiles[st.frac < 0.5 ? p.at : p.to];
      if (snap.vis[tile.idx] !== 1) continue;
      const q = project(x, y, surfaceLevel(tile));
      if (inRect(q.sx, q.sy, rect)) out.push({ depth: y + PERSON_DEPTH, sx: q.sx, sy: q.sy, person: p, rec });
    }
  }

  function collectCreatures(snap, map, rect, out) {
    for (const c of snap.animals) {
      const rec = st.creatures.get(c.id), x = lerp(rec.prev.x, rec.cur.x, st.frac), y = lerp(rec.prev.y, rec.cur.y, st.frac);
      const tile = map.tiles[st.frac < 0.5 ? c.at : c.to];
      if (snap.vis[tile.idx] !== 1) continue;
      const q = project(x, y, surfaceLevel(tile));
      if (inRect(q.sx, q.sy, rect)) out.push({ depth: y + PERSON_DEPTH, sx: q.sx, sy: q.sy, creature: c, rec });
    }
  }

  function collectSites(snap, map, rect, out) {
    for (const s of snap.sites) {
      const t = map.tiles[s.tile];
      if ((s.stage === 'done' && s.type === 'bridge') || snap.vis[s.tile] !== 1 || !inRect(t.sx, t.sy, rect)) continue;
      if (s.type === 'farm' && s.stage === 'done') { out.push({ depth: t.py + SITE_DEPTH, farm: { t, crop: s.crop || 0, sow: s.sow } }); continue; }
      siteItems(s, map, out);
      if (s.type === 'pen' && s.stage === 'done' && s.herd > 0) out.push({ depth: t.py + SITE_DEPTH + HERD_DEPTH, herd: { t, n: s.herd, id: s.id } });
    }
  }

  /** Viewport Culling : เก็บเฉพาะของที่อยู่ในจอและไม่ติดหมอก · เรียงลึก→ตื้น */
  function collect(snap, map, rect) {
    const out = [];
    collectNature(snap, map, rect, out);
    st.rect = rect;
    collectSites(snap, map, rect, out);
    collectPeople(snap, map, rect, out);
    collectCreatures(snap, map, rect, out);
    st.items = out.sort((a, b) => a.depth - b.depth);
    return st.items;
  }

  /** id ของคนที่อยู่ใต้จุดนี้ (พิกัดโลก) จากของที่วาดเฟรมล่าสุด · คนหน้าสุดชนะ · ไม่มี = null */
  function personAt(x, y) {
    for (let i = st.items.length - 1; i >= 0; i--) {
      const it = st.items[i];
      if (it.person && Math.abs(x - it.sx) <= PERSON_HIT.w && y <= it.sy + PERSON_HIT.down && y >= it.sy - PERSON_HIT.up) return it.person.id;
    }
    return null;
  }

  /** ภาพพื้นฐาน : PNG ก่อน · ยังโหลดไม่เสร็จหรือไม่มีไฟล์ = SVG ที่วาดด้วยโค้ด */
  function baseImage(key) {
    const png = rasterPath(key);
    return (png && loader.url(png)) || loader.get(baseArt(key));
  }

  /** สไปรต์ทั่วไป · กองไฟที่ดับแล้ววาดกองเถ้าแทนเปลวไฟ */
  function drawSprite(ctx, it, img) {
    const k = VIEW.spriteScale * it.scale, x = it.sx - VIEW.spriteAnchor.x * k, y = it.sy - VIEW.spriteAnchor.y * k;
    if (it.key === 'campfire' && !it.lit) drawDeadFire(ctx, img, x, y, 64 * k);
    else ctx.drawImage(img, x, y, 64 * k, 64 * k);
  }

  function paint(ctx, items, season) {
    const sheets = [loader.url(VILLAGER.sheet.path), loader.url(VILLAGER_SHEET2_PATH)], herdSheet = loader.url(HERD_VIEW.path);
    const creatureSheets = { animals: loader.url(CREATURE_VIEW.animals.path), outsiders: loader.url(CREATURE_VIEW.outsiders.path) };
    if (st.nat) drawCleared(ctx, st.nat.bare, st.rect);
    if (st.map && st.snap) drawFlood(ctx, st.map, st.snap, st.rect, st.time);
    if (st.map && st.snap) drawPlaceOverlay(ctx, st.map, st.snap.vis, st.rect);
    for (const it of items) {
      if (it.person) { drawVillager(ctx, it, sheets); continue; }
      if (it.creature) { drawCreature(ctx, it, creatureSheets); continue; }
      if (it.farm) { drawFarm(ctx, it.farm.t, it.farm.crop, it.farm.sow); continue; }
      if (it.herd) { if (herdSheet) drawHerd(ctx, it.herd, herdSheet, st.time); continue; }
      const img = baseImage(it.kind === 'site' ? it.key : artKey(it.kind, season));
      if (img) drawSprite(ctx, it, img);
    }
    drawSmoke(ctx, fires(), st.time);
  }

  /** จุดบนโลก (พิกัดจอโลก) ของกองไฟที่ติดอยู่ · isoMap แปลงเป็นพิกัดจอ */
  function fires() {
    const out = [];
    for (const s of st.snap ? st.snap.sites : []) {
      if (s.type !== 'campfire' || s.stage !== 'done' || !s.lit || st.snap.vis[s.tile] !== 1) continue;
      const t = st.map.tiles[s.tile], p = project(t.px, t.py, surfaceLevel(t));
      out.push({ sx: p.sx, sy: p.sy - FIRE_LIFT });
    }
    return out;
  }

  /** อากาศทับจอ : สีฤดู · สีอากาศ · กลางคืน · แสงไฟ · หิมะ · ฝน · fade = { from, k } ระหว่างเฟดข้ามฤดู (ไล่สีและความเข้มฝน/หิมะจากฤดูเดิม) */
  function drawWeather(ctx, w, h, snap, time, fireScreen, zoom, fade = null) {
    const { season, light } = snap.clock, wx = snap.weather, was = fade ? flagsOf(fade.from) : {};
    const power = (flag) => (fade ? (wx[flag] ? fade.k : 0) + (was[flag] ? 1 - fade.k : 0) : wx[flag] ? 1 : 0);
    tintScreen(ctx, w, h, SEASON_TINT[season], fade ? fade.k : 1);
    if (fade) tintScreen(ctx, w, h, SEASON_TINT[fade.from], 1 - fade.k);
    if (wx.flood) tintScreen(ctx, w, h, WEATHER_TINT.flood);
    for (const k of ['drought', 'rain']) tintScreen(ctx, w, h, WEATHER_TINT[k], power(k));
    nightLayer(ctx, w, h, light);
    for (const f of fireScreen) fireGlow(ctx, f, zoom, season, time, light);
    if (power('snow') > 0) snowfall(ctx, w, h, time, power('snow'));
    if (power('rain') > 0) rainfall(ctx, w, h, time, power('rain'));
  }

  const count = () => ({ people: st.people.size, creatures: st.creatures.size, sites: st.snap ? st.snap.sites.length : 0 });
  return { update, collect, paint, fires, drawWeather, count, personAt };
}
