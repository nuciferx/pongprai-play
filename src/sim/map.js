// map.js — แผนที่ช่องหกเหลี่ยม (odd-r) : V1 48×48 (หุบเขาเดิม) · V2 108×108 (หุบเขาใหญ่ มีจุดตั้งแคมป์ให้เลือก) : ค่าคงที่แผนที่ · เรขาคณิตหกเหลี่ยม · สร้างแผนที่จาก seed
// import ได้เฉพาะ gameDb.js (ตาราง MOVE.blocked ใช้หา map.start)
// Pure JS : 0 DOM · ไม่ import อะไรนอก src/sim · ช่องที่ได้ไม่มีพิกัดจอ (sx, sy, bottom) — ชั้นวาดเติมเอง · ความสึกของทางเก็บรายขอบใน w.wear
// ช่องเรียงแบบแถวเหลื่อม (odd-r) : ช่อง (x,y) ในแถวคี่เลื่อนขวาครึ่งช่อง
// พิกัดต่อเนื่อง plan (px,py) : 1 หน่วย = ระยะระหว่างจุดกลางช่องที่ติดกัน
import { BUILD, BUILDINGS, GAME_META, HUB, MOVE, PATH_B, PROSPECT, SEASONS, START, UNITS, VISION, WEAR } from './gameDb.js';

/** แผนที่ : แม่น้ำไหลตามแกน y กว้าง 2 ช่อง · ค่ายอยู่ริมน้ำฝั่งบ้าน · แถบริมน้ำ (riverbank) เฉพาะช่วงใกล้ค่าย */
export const MAP = Object.freeze({
  size: 48, riverBase: 24, riverAmp1: 3, riverAmp2: 2, riverWidth: 2, campY: 24, campGap: 3,
  bankSection: 9, campClear: 3, noiseCell: 6, edgeNoise: 0.5, siteTries: 60, firstSiteTries: 400, siteGap: 6, bump: 0.7,
});
/** ภูมิประเทศต่อ biome : รัศมีก้อน · ชนิดช่อง · ความสูง · ระยะห่างขั้นต่ำจากค่าย */
export const BIOME_SHAPE = Object.freeze({
  forest: { radius: 8, type: 'forest', h: 1, minCamp: 8, maxCamp: 12 },
  upland: { radius: 6, type: 'upland', h: 2, minCamp: 12 },
  marsh: { radius: 5, type: 'marsh', h: 1, minCamp: 11 },
  cliff_cave: { radius: 6, type: 'cave', h: 3, minCamp: 9, maxCamp: 12 },
  crag: { radius: 5, type: 'cave', h: 3, minCamp: 14 },
  plain: { radius: 7, type: 'plain', h: 1, minCamp: 11 },
  salt_flat: { radius: 5, type: 'salt_flat', h: 1, minCamp: 12 },
});
export const BIOME_RIVERBANK = 'riverbank';
/** แผนที่ V2 (หุบเขาใหญ่) : แม่น้ำกว้าง riverWidth ช่อง ไหลเลี้ยว (ความชันรวมของคลื่น < 1 ช่อง/แถว ช่องน้ำจึงต่อกันเสมอ) · ภูเขาลูกละมุมของหุบเขา ฝั่งละ 2 · หน่วย = ช่อง
 *  bank = แอ่งริมน้ำเป็นช่วง ๆ (noise ตามแนวน้ำ > bankCut) กว้าง bankWidth · slope = ไหล่เขาป่าไม้กว้าง slopeWidth ล้อมเชิงเขาเป็นช่วงมุม (สัดส่วน slopeShare · ช่วงที่เหลือเป็นตีนผาเปล่าให้ทางธรรมชาติ)
 *  forestShare = ป่าทั้งแผนที่ (รวมไหล่เขา) · blobs = ก้อนภูมิประเทศอื่นต่อฝั่ง [ชนิด, รัศมีต่ำสุด, สูงสุด, จำนวน] · groves = ป่าบนที่ราบต่อฝั่ง [รัศมีต่ำสุด, สูงสุด, จำนวน]
 *  groveBank = ป่าฝั่งบ้านห่างน้ำได้ไม่เกินนี้ : ไม้กับดินเหนียวต้องเห็นพร้อมกันจากจุดตั้งแคมป์ (ไม่มีไม้ในระยะเห็น = หนาวตายฤดูหนาวแรก) */
export const MAP_V2 = Object.freeze({
  size: 108, riverBase: 0.54, riverAmp1: 8, riverFreq1: 0.055, riverAmp2: 3.5, riverFreq2: 0.12, riverWidth: [2, 3], riverCell: 11,
  bankCell: 8, bankCut: 0.42, bankWidth: [1, 4], noiseCell: 7, bump: 0.74, edgeNoise: 0.5, tries: 400,
  mountain: { radius: [10, 14], tallRadius: [13, 14], edge: 3, river: 7, gap: 6 }, slopeWidth: [2, 4], slopeShare: 0.56, knoll: 0.42,
  forestShare: 0.11, groves: [7, 10, 3], groveBank: 4, blobs: [['upland', 6, 8, 2], ['marsh', 4, 6, 1], ['salt_flat', 4, 5, 1]],
});
/** ชั้นของภูเขา V2 : ฐานกว้างขึ้น ยอดเล็กลง (รูปเดียวกับ MOUNTAIN.rings) */
const RINGS_V2 = Object.freeze([[0.09, 'peak', 7], [0.2, 'peak', 6], [0.33, 'peak', 5], [0.48, 'peak', 4], [0.76, 'cave', 3], [1, 'cave', 2]]);
/** จุดตั้งแคมป์เด่น V2 : edge = ห่างขอบแผนที่ขั้นต่ำ · gap = ห่างกันขั้นต่ำ (ลดลงทีละน้อยถ้าหาไม่ครบ) · need = ระยะสูงสุดถึงของจำเป็น (ช่อง) เรียงจากเข้มไปผ่อน
 *  ดินเหนียว (lowland) และป่าต้องอยู่ในระยะเห็นเริ่มต้นเสมอ (START.visionRadius 6) : ไม่เห็นดินเหนียว = ขยายแคมป์ เตาเผา บ้านไม้ ค้างทั้งหมด · ไม่เห็นป่า = ไม่มีฟืน · ภูเขาไกลขึ้นได้ */
export const CAMP_SPOT = Object.freeze({ edge: 4, gap: 14, minGap: 8, needs: [{ lowland: 5, forest: 5, cave: 24 }, { lowland: 5, forest: 5 }, { lowland: 6, forest: 6 }] });
/** ภูเขา (ก้อน biome ชนิด cave) เป็นชั้นเส้นระดับ : rings = [สัดส่วนรัศมีที่ชั้นนี้สิ้นสุด (ขอบหยักตาม noise น้อยลงเมื่อเข้าใกล้ยอด ยอดจึงเล็กและอยู่กลางเสมอ), ชนิดช่อง, ระดับ] เรียงจากยอดลงตีน
 *  ทางธรรมชาติ (map.trails) ขึ้นทีละชั้น : trailTurn = มุม (rad) ที่ทางของชั้นถัดขึ้นไปเยื้องจากชั้นล่าง (วนรอบเขา) · trailPerLevel = ช่องตีนผาของทางต่อระดับที่ต่าง (ปัดขึ้น · 1 = ทางขึ้นตรงที่ช่องตีนผาช่องเดียว ภาพวาดเป็นขั้นเส้นระดับในเนื้อเขา)
 *  trailGap = โอกาสที่ชั้นเหนือชั้นตีนเขาไม่มีทางธรรมชาติ (ต้องตั้งนั่งร้านขึ้นต่อ) */
export const MOUNTAIN = Object.freeze({ rings: [[0.13, 'peak', 7], [0.3, 'peak', 6], [0.45, 'peak', 5], [0.58, 'peak', 4], [0.78, 'cave', 3], [1, 'cave', 2]], trailTurn: 2.4, trailPerLevel: 1, trailGap: 0.5, trailSalt: 911 });
/** biome ที่อยู่ฝั่งบ้านเสมอ (riverbank อยู่ฝั่งบ้านโดยโครงสร้าง) · ที่เหลือมีโอกาสครึ่งหนึ่งที่จะอยู่ฝั่งตรงข้าม */
export const HOME_ONLY = Object.freeze(['forest', 'cliff_cave']);
export const ACROSS_CHANCE = 0.5;
/** biome ที่วางก่อนเสมอตามลำดับ (ถ้ำเริ่มต้นกับป่าต้องมีที่ ไม่ถูก biome อื่นแย่งตำแหน่ง) */
export const PLACE_FIRST = Object.freeze(['cliff_cave', 'forest']);
export const TILE_TYPE = Object.freeze({
  filler: 'plain', riverbank: 'lowland', stream: 'stream', peak: 'peak',
});

/** ค่าสุ่มคงที่ 0..1 ต่อช่อง (ไม่ใช้ Math.random ภาพจึงนิ่ง) */
export const tileHash = (x, y, salt = 0) => ((((x * 73856093) ^ (y * 19349663) ^ (salt * 83492791)) >>> 0) % 1000) / 1000;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** value noise เรียบ 0..1 */
function vnoise(x, y, salt) {
  const x0 = Math.floor(x), y0 = Math.floor(y), sm = (t) => t * t * (3 - 2 * t);
  const fx = sm(x - x0), fy = sm(y - y0), h = (a, b) => tileHash(a, b, salt);
  const top = h(x0, y0) * (1 - fx) + h(x0 + 1, y0) * fx, bot = h(x0, y0 + 1) * (1 - fx) + h(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bot * fy;
}
// ====================== เรขาคณิตหกเหลี่ยม ======================
export const S3 = Math.sqrt(3);
/** ระยะระหว่างแถวในหน่วย plan */
export const ROW = S3 / 2;
/** เพื่อนบ้านข้ามขอบ 0..5 (axial) : E SE SW W NW NE · ขอบ e อยู่ระหว่างมุม e กับ e+1 */
export const HEX_DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const tileAt = (map, x, y) => (x >= 0 && y >= 0 && x < map.w && y < map.h ? map.tiles[y * map.w + x] : null);
/** จุดกลางของช่อง (x,y) ในพิกัด plan */
export const planOf = (x, y) => ({ px: x + 0.5 * (y & 1), py: y * ROW });
/** plan → จอ (หน่วยโลก) ที่ระดับความสูง level */
const axialQ = (t) => t.x - (t.y - (t.y & 1)) / 2;
/** เพื่อนบ้านข้ามขอบ e ของช่อง t (null = นอกแผนที่) */
export function neighbor(map, t, e) {
  const q = axialQ(t) + HEX_DIRS[e][0], r = t.y + HEX_DIRS[e][1];
  return tileAt(map, q + (r - (r & 1)) / 2, r);
}
/** ความลึกของช่องป่า : ระยะ (ช่อง) ถึงช่องที่ไม่ใช่ป่าใกล้สุด · ช่องป่าติดนอกป่าหรือขอบแผนที่ = 1 · ไม่ใช่ป่า = 0 · ไม่สุ่ม */
export function forestDepths(map) {
  const depth = new Uint8Array(map.tiles.length), isForest = (t) => !!t && t.type === 'forest';
  let ring = map.tiles.filter((t) => isForest(t) && [0, 1, 2, 3, 4, 5].some((e) => !isForest(neighbor(map, t, e))));
  for (let d = 1; ring.length; d++) {
    const next = [];
    for (const t of ring) depth[t.idx] = d;
    for (const t of ring) for (let e = 0; e < 6; e++) { const n = neighbor(map, t, e); if (isForest(n) && !depth[n.idx] && !next.includes(n)) next.push(n); }
    ring = next;
  }
  return depth;
}
/** ระยะเป็นจำนวนช่อง (a, b มี x, y) */
export const hexDist = (a, b) => {
  const dq = axialQ(a) - axialQ(b), dr = a.y - b.y;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};
/** ขอบระหว่างช่องติดกัน a b เป็นผาไหม (เรขาคณิตล้วน) : ระดับต่างกัน ≥ MOVE.cliffDrop หรือ (≥ MOVE.rockCliffDrop และช่องที่สูงกว่าเป็นชนิดหิน MOVE.rockTypes) */
export function isCliff(a, b) {
  const drop = Math.abs(a.h - b.h), high = a.h > b.h ? a : b;
  return drop >= MOVE.cliffDrop || (drop >= MOVE.rockCliffDrop && MOVE.rockTypes.includes(high.type));
}
/** ช่อง t เป็นขอบลาด (rim) : มีช่องติดกันที่ต่ำกว่า (h น้อยกว่า) และช่องนั้นไม่ใช่ลำธาร · ภาพ 3D แกะขั้นบันไดลงในช่องที่สูงกว่า อาคารบนขอบจึงลอย */
export function isRim(map, t) {
  for (let e = 0; e < 6; e++) {
    const n = neighbor(map, t, e);
    if (n && n.h < t.h && n.type !== 'stream') return true;
  }
  return false;
}

/** เดินเลียบตีนผาจากช่อง t0 (ผาอยู่ทิศ f0) หมุนทาง turn (+1 | -1) จนได้ len ช่อง : ช่องถัดไป = ช่องติดกันช่องแรกนับจากทิศผาที่ไม่ใช่ผา (h < topH) ต้องระดับเดียวกับ t0 เดินได้ และ free · ไปต่อไม่ได้ = null */
function trailWalk(map, t0, f0, turn, len, topH, free) {
  const tiles = [t0.idx];
  let cur = t0, f = f0;
  while (tiles.length < len) {
    let k = 1, n = null;
    for (; k <= 3; k++) { n = neighbor(map, cur, (f + k * turn + 12) % 6); if (!n || n.h < topH) break; }
    if (k > 3 || !n || n.h !== t0.h || MOVE.blocked.includes(n.type) || tiles.includes(n.idx) || !free(n)) return null;
    f = (f + (k - 2) * turn + 12) % 6;
    cur = n;
    tiles.push(n.idx);
  }
  return neighbor(map, cur, f).h === topH ? { tiles, face: f } : null;   // ปลายทางต้องขึ้นชั้นเดียวกับที่เริ่มเลียบ
}
/** แนวทางขึ้นเขาที่เริ่มจากตีนผาช่อง start : { tiles: ช่องตีนผาเรียงจากล่างขึ้นบน ยาว ceil(MOUNTAIN.trailPerLevel × ระดับที่ต่าง), face: ทิศจากช่องสุดท้ายไปช่องบน } · ลองวนตามเข็มก่อนแล้วทวนเข็ม · free(tile) = ช่องนี้ว่างให้ทางผ่านไหม · ไม่มีผาหรือไม่มีที่พอ = null */
export function trailPlan(map, start, free = () => true) {
  const t0 = map.tiles[start], f0 = cliffFace(map, t0);
  if (f0 < 0) return null;
  const topH = neighbor(map, t0, f0).h, len = Math.ceil(MOUNTAIN.trailPerLevel * (topH - t0.h));
  return trailWalk(map, t0, f0, 1, len, topH, free) || trailWalk(map, t0, f0, -1, len, topH, free);
}
/** ทิศ (0..5) ของช่องสูงกว่าที่คั่นด้วยผาจากช่อง t : เลือกช่องที่สูงที่สุด เท่ากันเอาทิศต่ำสุด · ไม่มี = -1 */
export function cliffFace(map, t) {
  let best = -1, bestH = t.h;
  for (let e = 0; e < 6; e++) {
    const n = neighbor(map, t, e);
    if (n && n.h > bestH && isCliff(t, n)) { best = e; bestH = n.h; }
  }
  return best;
}
/** ช่องที่จุด plan (px,py) ตกอยู่ (ปัดแบบ cube) */
export function tileAtPoint(map, px, py) {
  const X = px * S3, Y = py * S3, fq = (S3 / 3) * X - Y / 3, fr = (2 / 3) * Y, fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr);
  const s = Math.round(fs), dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return tileAt(map, q + (r - (r & 1)) / 2, r);
}
const planDist = (x1, y1, x2, y2) => { const a = planOf(x1, y1), b = planOf(x2, y2); return Math.hypot(a.px - b.px, a.py - b.py); };

// ====================== สร้างแผนที่ (deterministic จาก seed) ======================
function makeRiver(rng, n) {
  const p1 = rng() * 6.28, p2 = rng() * 6.28, out = [];
  for (let y = 0; y < n; y++) {
    out.push(Math.round(MAP.riverBase + MAP.riverAmp1 * Math.sin(y * 0.19 + p1) + MAP.riverAmp2 * Math.sin(y * 0.07 + p2)));
  }
  return out;
}

function trySite(rng, river, camp, sites, shape, side, n, tries) {
  for (let i = 0; i < tries; i++) {
    const y = 6 + Math.floor(rng() * (n - 12));
    const lo = side === 'home' ? 5 : river[y] + 8, hi = side === 'home' ? river[y] - 6 : n - 6;
    if (hi <= lo) continue;
    const x = lo + Math.floor(rng() * (hi - lo));
    const d = planDist(x, y, camp.x, camp.y), farEnough = d >= shape.minCamp && d <= (shape.maxCamp || Infinity);
    if (farEnough && sites.every((s) => s.side !== side || planDist(s.x, s.y, x, y) >= MAP.siteGap)) return { x, y };
  }
  return null;
}

/** ตั้งศูนย์กลางก้อน biome : ฝั่งตาม across (forest/riverbank อยู่ฝั่งบ้านเสมอ) */
function placeSites(rng, river, camp, across, n) {
  const sites = [];
  const rest = Object.keys(BIOME_SHAPE).filter((k) => !PLACE_FIRST.includes(k)), keys = [...PLACE_FIRST, ...rest];
  for (const key of keys) {
    const side = across[key] ? 'far' : 'home', shape = BIOME_SHAPE[key];
    const tries = PLACE_FIRST.includes(key) ? MAP.firstSiteTries : MAP.siteTries;
    const at = trySite(rng, river, camp, sites, shape, side, n, tries);
    if (at) sites.push({ key, side, x: at.x, y: at.y, shape });
  }
  return sites;
}

function pickSite(x, y, side, sites, salt) {
  const wobble = (vnoise(x / 3, y / 3, salt + 7) - 0.5) * MAP.edgeNoise;
  let best = null, bestD = 1;
  for (const s of sites) {
    if (s.side !== side) continue;
    const d = planDist(x, y, s.x, s.y) / s.shape.radius + wobble;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { site: best, d: bestD, wobble } : null;
}

function landTile(x, y, side, ctx) {
  const bump = vnoise(x / MAP.noiseCell, y / MAP.noiseCell, ctx.salt) > MAP.bump ? 1 : 0;
  const t = { type: TILE_TYPE.filler, h: 1 + bump, biome: null };
  if (hexDist({ x, y }, ctx.camp) <= MAP.campClear) return { ...t, h: 1 };
  const bank = side === 'home' && x >= ctx.river[y] - MAP.riverWidth && Math.abs(y - ctx.camp.y) <= MAP.bankSection;
  if (bank) return { type: TILE_TYPE.riverbank, h: 1, biome: BIOME_RIVERBANK };
  const hit = pickSite(x, y, side, ctx.sites, ctx.salt);
  if (!hit) return t;
  const shape = hit.site.shape, core = hit.d < 0.35;
  if (shape.type === 'cave') { const raw = hit.d - hit.wobble, at = raw + hit.wobble * raw; const [, type, h] = MOUNTAIN.rings.find(([d]) => at < d) || MOUNTAIN.rings[MOUNTAIN.rings.length - 1]; return { type, h, biome: hit.site.key }; }
  const lift = shape.type === 'upland' && core ? 1 : 0;
  return { type: shape.type, h: shape.h + lift, biome: hit.site.key };
}

function makeTile(x, y, ctx) {
  const rx = ctx.river[y], side = x < rx ? 'home' : x >= rx + MAP.riverWidth ? 'far' : 'river';
  const base = side === 'river' ? { type: TILE_TYPE.stream, h: 0, biome: null } : landTile(x, y, side, ctx);
  return { x, y, ...base, side, idx: y * MAP.size + x, ...planOf(x, y) };
}

/** เลือกฝั่งของแต่ละ biome จาก rng (HOME_ONLY ไม่สุ่ม) : { [biome]: true = ฝั่งตรงข้ามแม่น้ำ } */
function pickAcross(rng) {
  const across = {};
  for (const key of Object.keys(BIOME_SHAPE)) across[key] = !HOME_ONLY.includes(key) && rng() < ACROSS_CHANCE;
  return across;
}

const walkable = (t) => !!t && !MOVE.blocked.includes(t.type);

/** จุดเริ่ม (H15) : ช่อง plain ฝั่งบ้านที่เพื่อนบ้านเดินได้ครบ 6 ช่อง ใกล้ camp ที่สุด (เสมอกันเอา idx ต่ำ) · camp อยู่ริมน้ำและมีที่ราบโล่งรอบตัว (campClear) ป่าอยู่ใกล้ · ไม่มี = null
 *  ช่อง cave ที่เหลือคงเป็นภูมิประเทศ (หิน แร่ดีบุก ที่ทำเหมือง) */
function findStart(map) {
  let best = null, bestD = Infinity;
  for (const t of map.tiles) {
    if (t.type !== 'plain' || t.side !== 'home') continue;
    let open = 0;
    for (let e = 0; e < 6; e++) if (walkable(neighbor(map, t, e))) open++;
    const d = hexDist(t, map.camp);
    if (open === 6 && d < bestD) { best = t; bestD = d; }
  }
  return best ? { x: best.x, y: best.y, idx: best.idx } : null;
}

const isRock = (t) => MOVE.rockTypes.includes(t.type);
/** ตีนเขาราบ : ช่องดินที่ติดช่องหินถูกกดลงระดับ 1 (ขอบภูเขาเป็นผาทุกด้าน ขึ้นได้ทางธรรมชาติหรือนั่งร้านเท่านั้น) · ยกเว้นไหล่เขาป่าไม้ของ V2 (slopeForest) ซึ่งเดินขึ้นชั้นตีนเขาได้ */
function flattenFeet(map) {
  const feet = map.tiles.filter((t) => !isRock(t) && t.h > 1 && !t.slopeForest && [0, 1, 2, 3, 4, 5].some((e) => { const n = neighbor(map, t, e); return n && isRock(n); }));
  for (const t of feet) t.h = 1;
}

/** ทางธรรมชาติขึ้นชั้นระดับ h ของภูเขา s : เริ่มจากช่องตีนผา (ระดับ h - 1 ติดช่อง cave ระดับ h ของเขาลูกนี้) ที่ทิศจากศูนย์กลางเขาใกล้มุม want ที่สุด และวางแนวทางได้ · ไม่มี = null */
function trailAt(map, s, h, want, free) {
  const c = planOf(s.x, s.y), off = (t) => { const a = Math.atan2(t.py - c.py, t.px - c.px) - want; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  const onRing = (n) => !!n && n.h === h && n.type === s.shape.type && n.biome === s.key;
  const feet = map.tiles.filter((t) => t.h === h - 1 && walkable(t) && free(t) && [0, 1, 2, 3, 4, 5].some((e) => onRing(neighbor(map, t, e))));
  for (const t of feet.sort((a, b) => off(a) - off(b) || a.idx - b.idx)) {
    const plan = trailPlan(map, t.idx, free), top = plan ? neighbor(map, map.tiles[plan.tiles[plan.tiles.length - 1]], plan.face) : null;
    if (top && walkable(top) && top.biome === s.key) return plan;   // ปลายทางต้องขึ้นเขาลูกนี้ (เขาสองลูกชิดกันได้)
  }
  return null;
}

/** ทางธรรมชาติของภูเขาทุกลูก : [{ tiles, face }] ชั้นละทาง เยื้องกัน MOUNTAIN.trailTurn ให้วนรอบเขา · ชั้นตีนเขามีทางเสมอ (ถ้ามีที่) ชั้นบนขาดได้ตาม MOUNTAIN.trailGap · ช่องของทางไม่ซ้ำกันและไม่ทับลานค่าย */
function makeTrails(map) {
  const trails = [], taken = new Set(), free = (n) => !taken.has(n.idx) && (!map.camp || hexDist(n, map.camp) > MAP.campClear + 1);
  const levels = MOUNTAIN.rings.filter(([, type]) => !MOVE.blocked.includes(type)).map(([, , h]) => h).sort((a, b) => a - b);
  for (const s of map.sites.filter((x) => x.shape.type === 'cave')) {
    const base = tileHash(s.x, s.y, MOUNTAIN.trailSalt) * 2 * Math.PI;
    const plans = levels.map((h, lv) => (lv && tileHash(s.x, s.y, MOUNTAIN.trailSalt + lv) < MOUNTAIN.trailGap ? null : trailAt(map, s, h, base + lv * MOUNTAIN.trailTurn, free)));
    for (const p of plans.filter(Boolean)) { trails.push(p); p.tiles.forEach((i) => taken.add(i)); }
  }
  return trails;
}

/** สร้างแผนที่ 48×48 : { w, h, tiles, order, camp, start, river, sites, key, trails } · seed เดียวกัน = แผนที่เดียวกัน
 *  ฝั่งของ biome เลือกจาก seed ที่นี่ · tiles เรียงตามแถวอยู่แล้ว = ลำดับวาดหลัง→หน้า */
function buildMapV1(seed) {
  const n = MAP.size, rng = makeRng(seed), river = makeRiver(rng, n);
  const camp = { y: MAP.campY, x: river[MAP.campY] - MAP.campGap };
  const sites = placeSites(rng, river, camp, pickAcross(rng), n);
  const ctx = { river, camp, sites, salt: (seed % 9973) + 1 };
  const tiles = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) tiles.push(makeTile(x, y, ctx));
  const map = { w: n, h: n, tiles, order: tiles, camp, start: null, river, sites, key: mapKey(seed) };
  flattenFeet(map);
  map.start = findStart(map);
  map.trails = makeTrails(map);
  return map;
}

// ====================== สร้างแผนที่ V2 (หุบเขาใหญ่) ======================
const lerpInt = (f, [lo, hi]) => lo + Math.min(hi - lo, Math.floor(f * (hi - lo + 1)));
const HOME = 'home', FAR = 'far';

/** แม่น้ำ V2 : { river: ช่องแรกของน้ำต่อแถว, width: ความกว้างต่อแถว } */
function makeRiverV2(rng, n, salt) {
  const M = MAP_V2, p1 = rng() * 6.28, p2 = rng() * 6.28, river = [], width = [];
  for (let y = 0; y < n; y++) {
    river.push(Math.round(n * M.riverBase + M.riverAmp1 * Math.sin(y * M.riverFreq1 + p1) + M.riverAmp2 * Math.sin(y * M.riverFreq2 + p2)));
    width.push(lerpInt(vnoise(y / M.riverCell, 3, salt + 31), M.riverWidth));
  }
  return { river, width };
}

/** ช่องว่าง (ช่อง) จากจุด (x,y) ถึงแม่น้ำในแถวที่ก้อนรัศมี r ครอบ · ติดลบ = ล้ำน้ำหรืออยู่ผิดฝั่ง */
function riverRoom(ctx, side, x, y, r) {
  let room = Infinity;
  for (let k = Math.max(0, Math.floor(y - r)); k <= Math.min(ctx.n - 1, Math.ceil(y + r)); k++) {
    room = Math.min(room, side === HOME ? ctx.river[k] - x : x - ctx.river[k] - ctx.width[k] + 1);
  }
  return room - r;
}

/** สุ่มศูนย์กลางก้อนรัศมี r ในฝั่ง side แถว [y0, y1] : ห่างขอบ edge ห่างน้ำ river และไม่ทับก้อนเดิมเกิน (ระยะ ≥ ผลรวมรัศมี × ตัวคูณใน spaced) · ไม่มีที่ = null */
function placeBlob(rng, ctx, side, r, [y0, y1], { edge, river, riverMax = Infinity, spaced }) {
  for (let i = 0; i < MAP_V2.tries; i++) {
    const y = Math.floor(y0 + rng() * (y1 - y0 + 1)), x = Math.floor(rng() * ctx.n), room = Math.min(x, y, ctx.n - 1 - x, ctx.n - 1 - y) - r;
    if (room < edge) continue;
    const bank = riverRoom(ctx, side, x, y, r);
    if (bank >= river && bank <= riverMax && ctx.sites.every((s) => spaced(s, planDist(x, y, s.x, s.y)))) return { x, y };
  }
  return null;
}

/** ภูเขา 4 ลูก (ฝั่งละ 2 เหนือ/ใต้) : แต่ละลูกมี id ของตัวเอง (= key = biome ของช่อง) ทางขึ้นจึงไม่ปนเขาลูกอื่น · ลูกเด่น (tall) ฝั่งบ้าน 1 ลูกเสมอ ฝั่งไกลมีโอกาสครึ่งหนึ่ง · วางไม่ลง = ลดรัศมีทีละ 1 */
function placeMountains(rng, ctx) {
  const M = MAP_V2.mountain, north = rng() < 0.5, farTall = rng() < 0.5, mid = ctx.n / 2;
  const slots = [[HOME, north, true], [HOME, !north, false], [FAR, !north, farTall], [FAR, north, false]];
  slots.forEach(([side, up, tall], i) => {
    const rows = up ? [0, mid - 6] : [mid + 6, ctx.n - 1], spaced = (r) => (s, d) => d >= r + s.shape.radius + M.gap;
    for (let r = lerpInt(rng(), tall ? M.tallRadius : M.radius); r >= M.radius[0]; r--) {
      const at = placeBlob(rng, ctx, side, r, rows, { edge: M.edge, river: M.river, spaced: spaced(r) });
      if (!at) continue;
      const id = `${i ? 'crag' : 'cliff_cave'}_${i + 1}`;
      ctx.sites.push({ id, key: id, side, ...at, tall, shape: { radius: r, type: 'cave', h: 3, tall } });
      return;
    }
  });
}

/** ก้อนภูมิประเทศและป่าบนที่ราบ : ฝั่งละชุดเท่ากัน (ทุกฝั่งมีลานเกลือ หนองน้ำ ที่ดอน ป่า) · ป่าแบ่งแถวเหนือ/กลาง/ใต้ให้กระจาย */
function placeLands(rng, ctx) {
  const M = MAP_V2, spaced = (r) => (s, d) => d >= (r + s.shape.radius) * (s.shape.type === 'cave' ? 1 : 0.8) + 1;
  const put = (side, type, range, rows, i) => {
    const r = lerpInt(rng(), range), at = placeBlob(rng, ctx, side, r, rows, { edge: -r / 2, river: type === 'forest' ? -1 : 2, riverMax: type === 'forest' && side === HOME ? M.groveBank : Infinity, spaced: spaced(r) });
    if (at) ctx.sites.push({ id: `${type}_${side}_${i + 1}`, key: type, side, ...at, shape: { ...BIOME_SHAPE[type], radius: r } });
  };
  for (const side of [HOME, FAR]) {
    const [lo, hi, count] = M.groves;
    for (let i = 0; i < count; i++) put(side, 'forest', [lo, hi], [(ctx.n * i) / count, (ctx.n * (i + 1)) / count - 1], i);
    for (const [type, a, b, k] of M.blobs) for (let i = 0; i < k; i++) put(side, type, [a, b], [0, ctx.n - 1], i);
  }
}

/** ขอบหยัก (สัดส่วนรัศมี) : cell เล็ก = หยักถี่ · ภูเขาใช้ cell ใหญ่ ขอบจึงเว้าโค้งเป็นผืนเดียว ไม่มีก้อนหินหลุดเดี่ยว */
const wobbleAt = (x, y, salt, cell = 3) => (vnoise(x / cell, y / cell, salt + 7) - 0.5) * MAP_V2.edgeNoise;
/** ก้อนที่ช่อง (x,y) อยู่ใกล้ที่สุดตามสัดส่วนรัศมี ในกลุ่ม list : { site, d: ระยะ ÷ รัศมี } */
function nearestBlob(list, x, y, side) {
  let hit = null;
  for (const site of list) {
    if (site.side !== side) continue;
    const d = planDist(x, y, site.x, site.y) / site.shape.radius;
    if (!hit || d < hit.d) hit = { site, d };
  }
  return hit;
}

/** ช่องบนภูเขาหรือไหล่เขาป่าไม้ : ไหล่เขา = วงนอกตีนเขา (กว้าง slopeWidth ช่องตาม noise) ในช่วงมุมที่เลือก · ไม่ใช่ทั้งสอง = null */
function mountainTile(x, y, side, ctx) {
  const hit = nearestBlob(ctx.mountains, x, y, side);
  if (!hit) return null;
  const { site, d } = hit, at = d + wobbleAt(x, y, ctx.salt, 6) * Math.min(1, d), r = site.shape.radius;
  if (at < 1) { const [, type, h] = RINGS_V2.find(([e]) => at < e); return { type, h, biome: site.key, ...(site.tall ? { tall: true } : {}) }; }
  const c = planOf(site.x, site.y), p = planOf(x, y), turn = Math.atan2(p.py - c.py, p.px - c.px) / Math.PI + 1, spin = tileHash(site.x, site.y, ctx.salt);
  const lobe = 0.5 + 0.5 * Math.sin((turn * 2 + spin * 2) * Math.PI);   // 2 ช่วงป่า 2 ช่วงผาเปล่ารอบเขา
  const width = MAP_V2.slopeWidth[0] + vnoise(x / 4, y / 4, ctx.salt + 13) * (MAP_V2.slopeWidth[1] - MAP_V2.slopeWidth[0]);
  return lobe > 1 - MAP_V2.slopeShare && (at - 1) * r < width ? { type: 'forest', h: 2, biome: 'forest', slopeForest: true } : null;
}

/** ช่องบกของ V2 (ยังไม่ใส่ป่าที่ราบ) : ภูเขา/ไหล่เขา → แอ่งริมน้ำ → ก้อนภูมิประเทศ → ที่ราบมีเนิน */
function landTileV2(x, y, side, ctx) {
  const M = MAP_V2, high = mountainTile(x, y, side, ctx);
  if (high) return high;
  const off = side === HOME ? ctx.river[y] - x : x - ctx.river[y] - ctx.width[y] + 1, wet = vnoise(y / M.bankCell, side === HOME ? 1 : 9, ctx.salt + 17);
  if (wet > M.bankCut && off <= M.bankWidth[0] + ((wet - M.bankCut) / (1 - M.bankCut)) * (M.bankWidth[1] - M.bankWidth[0]) + 1) return { type: TILE_TYPE.riverbank, h: 1, biome: BIOME_RIVERBANK };
  const hit = nearestBlob(ctx.lands, x, y, side), at = hit ? hit.d + wobbleAt(x, y, ctx.salt) : 1;
  if (at < 1) return { type: hit.site.shape.type, h: hit.site.shape.h + (hit.site.shape.type === 'upland' && at < 0.35 ? 1 : 0), biome: hit.site.key };
  return { type: TILE_TYPE.filler, h: 1 + (vnoise(x / M.noiseCell, y / M.noiseCell, ctx.salt) > M.bump ? 1 : 0), biome: null };
}

/** ป่าที่ราบ : เติมช่องที่ราบที่ใกล้ศูนย์กลางป่าที่สุด (สัดส่วนรัศมี + ขอบหยัก) จนป่าทั้งแผนที่ได้ forestShare พอดี */
function growForest(map, ctx) {
  const want = Math.round(map.tiles.length * MAP_V2.forestShare) - map.tiles.filter((t) => t.type === 'forest').length;
  const cand = map.tiles.filter((t) => t.type === TILE_TYPE.filler).map((t) => { const hit = nearestBlob(ctx.groves, t.x, t.y, t.side); return { t, d: hit ? hit.d + wobbleAt(t.x, t.y, ctx.salt) : Infinity }; });
  cand.sort((a, b) => a.d - b.d || a.t.idx - b.t.idx);
  for (const { t } of cand.slice(0, Math.max(0, want))) Object.assign(t, { type: 'forest', h: 1, biome: 'forest' });
}

/** เนินบนไหล่เขาป่าไม้ : ช่องที่รอบตัวสูง ≥ 2 หมดและไม่ติดช่องหินระดับ 3 ขึ้นไป (ผาชั้นบนยังเป็นผา) ยกเป็นระดับ 3 ตาม noise */
function raiseKnolls(map, salt) {
  const around = (t) => [0, 1, 2, 3, 4, 5].map((e) => neighbor(map, t, e));
  const ok = map.tiles.filter((t) => t.slopeForest && vnoise(t.x / 3, t.y / 3, salt + 23) > MAP_V2.knoll && around(t).every((n) => n && n.h === 2));
  for (const t of ok) t.h = 3;
}

/** แผนที่ V2 : โครงเดียวกับ V1 + campSpots · start/camp = campSpots[0] จนกว่าผู้เล่นจะเลือกจุดเอง (คำสั่ง settle_camp) */
function buildMapV2(seed, n) {
  const rng = makeRng(seed), salt = (seed % 9973) + 1, ctx = { n, salt, sites: [], ...makeRiverV2(rng, n, salt) };
  placeMountains(rng, ctx);
  placeLands(rng, ctx);
  const of = (keep) => ctx.sites.filter((s) => keep(s.shape.type));
  Object.assign(ctx, { mountains: of((t) => t === 'cave'), groves: of((t) => t === 'forest'), lands: of((t) => t !== 'cave' && t !== 'forest') });
  const tiles = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const rx = ctx.river[y], side = x < rx ? HOME : x >= rx + ctx.width[y] ? FAR : 'river';
    const base = side === 'river' ? { type: TILE_TYPE.stream, h: 0, biome: null } : landTileV2(x, y, side, ctx);
    tiles.push({ x, y, ...base, side, idx: y * n + x, ...planOf(x, y) });
  }
  const map = { w: n, h: n, tiles, order: tiles, camp: null, start: null, river: ctx.river, sites: ctx.sites, key: mapKey(seed, 2, n) };
  growForest(map, ctx);
  flattenFeet(map);
  raiseKnolls(map, salt);
  map.trails = makeTrails(map);
  map.campSpots = pickCampSpots(map);
  moveStart(map, map.campSpots[0].tile);
  return map;
}

/** ตั้งจุดเริ่มของแผนที่ (map.start และ map.camp) ที่ช่อง idx */
export function moveStart(map, idx) {
  const { x, y } = map.tiles[idx];
  map.start = { x, y, idx };
  map.camp = { x, y };
}

// ---------- จุดตั้งแคมป์ ----------
/** ช่องที่ตั้งแคมป์ได้ในแง่ภูมิประเทศ : ที่ราบฝั่งบ้าน ไม่ใช่ขอบลาด ห่างขอบแผนที่ เดินออกได้ครบ 6 ทิศ (ไม่มีน้ำ ผา หรือช่องปิดข้าง ๆ) */
function campOpen(map, t) {
  const edge = Math.min(t.x, t.y, map.w - 1 - t.x, map.h - 1 - t.y);
  if (t.type !== 'plain' || t.side !== HOME || edge < CAMP_SPOT.edge || isRim(map, t)) return false;
  return [0, 1, 2, 3, 4, 5].every((e) => { const n = neighbor(map, t, e); return walkable(n) && !isCliff(t, n); });
}

/** มาสก์ช่องที่ตั้งแคมป์ได้ (คำสั่ง settle_camp และหน้าเลือกจุด) : campOpen · ไม่ทับทางธรรมชาติหรืออาคาร · เดินถึงกันกับจุดเริ่มตั้งต้น (ไม่ใช่แอ่งที่ถูกผาล้อม) */
export function campStartMask(w) {
  const mask = new Uint8Array(w.map.tiles.length), reach = reachFromStart(w);
  for (const t of w.map.tiles) if (reach[t.idx] && campOpen(w.map, t) && !hasSite(w, t)) mask[t.idx] = 1;
  return mask;
}

/** ระยะ (ช่อง) จากทุกช่องถึงช่องใกล้สุดที่ผ่าน keep (ไม่ดูสิ่งกีดขวาง) */
function distTo(map, keep) {
  const nb = neighborTable(map), dist = new Uint16Array(map.tiles.length).fill(KEY_SPACE - 1), queue = [];
  for (const t of map.tiles) if (keep(t)) { dist[t.idx] = 0; queue.push(t.idx); }
  for (let k = 0; k < queue.length; k++) {
    for (let e = 0; e < 6; e++) {
      const ni = nb[queue[k] * 6 + e];
      if (ni >= 0 && dist[ni] > dist[queue[k]] + 1) { dist[ni] = dist[queue[k]] + 1; queue.push(ni); }
    }
  }
  return dist;
}

/** ช่องตั้งแคมป์ได้ในผืนที่เดินถึงกันผืนใหญ่ที่สุด */
function campPool(map) {
  const left = new Set(map.tiles.filter((t) => campOpen(map, t)).map((t) => t.idx));
  let best = [];
  for (const idx of left) {
    map.start = { idx };
    const mask = campStartMask({ map, sites: [] }), part = [...left].filter((i) => mask[i]);
    for (const i of part) left.delete(i);
    left.delete(idx);
    if (part.length > best.length) best = part;
  }
  return best;
}

/** คะแนนของทำเลแต่ละแบบ (ต่ำ = ดี) จากระยะ d ของช่อง : ริมน้ำ · ชายป่า · ที่ดอนใกล้เขาห่างน้ำ · กลางที่โล่ง */
const SPOT_COST = Object.freeze({
  riverbank: (d) => Math.abs(d.stream - 5) * 3 + d.lowland * 2 + d.forest,
  forest_edge: (d) => Math.abs(d.forest - 3) * 4 + d.lowland * 0.5 + d.cave * 0.2,
  upland_safe: (d) => Math.min(d.upland, d.slope) * 2 + Math.max(0, 14 - d.stream) * 1.5 + d.forest * 0.5,
  valley_center: (d) => Math.max(0, 9 - d.stream) * 3 + Math.max(0, 8 - d.rock) * 3 + d.middle * 0.6 + d.forest * 0.5,
});

/** จุดตั้งแคมป์เด่น [{ tile, kind }] ทำเลละจุด : ช่องคะแนนดีสุดที่มีของจำเป็นใกล้พอและห่างจุดก่อนหน้า ≥ gap · หาไม่ได้ = ลดระยะห่างจนถึง minGap แล้วผ่อน CAMP_SPOT.needs ขั้นถัดไป (จุดแรกต้องได้เสมอ) */
function pickCampSpots(map) {
  const near = { stream: (t) => t.type === 'stream', lowland: (t) => t.type === 'lowland' && t.side === HOME, forest: (t) => t.type === 'forest' && t.side === HOME, cave: (t) => t.type === 'cave' && t.side === HOME, rock: isRock, upland: (t) => t.type === 'upland', slope: (t) => !!t.slopeForest };
  const dist = Object.fromEntries(Object.entries(near).map(([k, keep]) => [k, distTo(map, keep)])), mid = (map.h - 1) / 2;
  const pool = campPool(map).map((i) => ({ i, t: map.tiles[i], d: { ...Object.fromEntries(Object.keys(dist).map((k) => [k, dist[k][i]])), middle: Math.abs(map.tiles[i].y - mid) } }));
  const spots = [], tiers = [...CAMP_SPOT.needs, {}], clear = ({ t }, gap) => spots.every((s) => hexDist(map.tiles[s.tile], t) >= gap);
  const bestOf = (cost, need, gap) => pool.filter((c) => Object.entries(need).every(([k, max]) => c.d[k] <= max) && clear(c, gap)).reduce((a, b) => (!a || cost(b.d) < cost(a.d) ? b : a), null);
  for (const [kind, cost] of Object.entries(SPOT_COST)) {
    let hit = null;
    for (const need of spots.length ? CAMP_SPOT.needs : tiers) for (let gap = CAMP_SPOT.gap; !hit && gap >= CAMP_SPOT.minGap; gap -= 2) hit = bestOf(cost, need, gap);
    if (hit) spots.push({ tile: hit.i, kind });
  }
  return spots;
}

/** แผนที่ของ seed : mapV 1 = หุบเขาเดิม 48×48 (สูตรเดิมทุกประการ) · mapV 2 = หุบเขาใหญ่ size×size */
export function buildMap(seed, { mapV = 1, size } = {}) {
  const map = mapV >= 2 ? buildMapV2(seed, size || MAP_V2.size) : buildMapV1(seed);
  map.mapV = mapV >= 2 ? 2 : 1;
  return map;
}

export const mapKey = (seed, mapV = 1, size = MAP_V2.size) => (mapV >= 2 ? `${seed}:v${mapV}:${size}` : String(seed));

// ====================== สายแร่ (นักหาแร่) ======================
/** salt ของ hash เรียงช่องของแร่แต่ละชนิด (ตามลำดับคีย์ใน PROSPECT.oreTiles) */
const ORE_SALT = 5000, ORE_SEED_SPACE = 100003;

/** สายแร่ของแผนที่ : [{ tile, res, left, found: false }] · เลือกจากช่องชนิดที่แร่นั้นอยู่ (PROSPECT.oreTiles) เรียงตาม hash ของ seed + ช่อง แล้วเอาช่องที่ห่างสายที่เลือกแล้วอย่างน้อย minGap จนครบ deposits
 *  กำหนดจาก seed ล้วน ๆ (ไม่ใช้ rand(w)) · มีช่องชนิดนั้นในแผนที่ = ได้อย่างน้อย 1 สาย (ช่องแรกไม่มีสายให้ชน) · หนึ่งช่องมีได้สายเดียว (แร่คนละชนิดไม่ซ้อนช่อง · ใบ L3) */
export function pickOreVeins(map, seed) {
  const out = [], used = new Set(), mix = ((seed >>> 0) % ORE_SEED_SPACE) + 1, trail = new Set((map.trails || []).flatMap((t) => t.tiles));   // ช่องของทางธรรมชาติไม่มีสายแร่ (วางเหมืองทับไม่ได้)
  Object.entries(PROSPECT.oreTiles).forEach(([res, types], i) => {
    const salt = ORE_SALT + i * 97 + mix;
    const cand = map.tiles.filter((t) => types.includes(t.type) && !trail.has(t.idx) && !used.has(t.idx)).sort((a, b) => tileHash(a.x, a.y, salt) - tileHash(b.x, b.y, salt) || a.idx - b.idx);
    const picked = [];
    for (const t of cand) {
      if (picked.length >= PROSPECT.deposits[res]) break;
      if (picked.every((u) => hexDist(u, t) >= PROSPECT.minGap)) picked.push(t);
    }
    for (const t of picked) { used.add(t.idx); out.push({ tile: t.idx, res, left: PROSPECT.units, found: false }); }
  });
  return out;
}

// ====================== เส้นทาง (A*) ======================
/** ต้นทุนก้าวต่ำสุดที่เป็นไปได้ (ภูมิประเทศถูกสุด × ทางสึกสุด) ใช้เป็นตัวคูณของ heuristic ให้ไม่เกินจริงเสมอ */
const MIN_STEP = Math.min(1, ...Object.values(MOVE.terrain)) * Math.min(1, ...Object.values(MOVE.wearMult));
const KEY_SPACE = 65536;
const STAGE_DONE = BUILD.stages[BUILD.stages.length - 1];

// ====================== สะพาน : ช่องที่ site กินและช่องที่ช่างยืนทำงาน ======================
/** ช่องทั้งหมดที่ site กิน : อาคารปกติ = ช่องเดียว · สะพาน (enablesCrossing) = ช่องน้ำทั้งความกว้างของแม่น้ำในแถวของช่องที่วาง */
export function siteSpan(map, site) {
  if (!BUILDINGS[site.type].enablesCrossing) return [site.tile];
  const y = map.tiles[site.tile].y;
  return map.tiles.slice(y * map.w, (y + 1) * map.w).filter((t) => t.side === 'river').map((t) => t.idx);
}

/** ช่องที่ช่าง/คนขนต้องไปยืนเพื่อทำงานที่ site : ปกติ = ช่องของ site · สะพานที่ยังไม่เสร็จ = ฝั่งที่ใกล้จุดเริ่มที่สุด · ไม่มีที่ยืน = null */
export function workTile(w, site) {
  if (!BUILDINGS[site.type].enablesCrossing || isWalkable(w, w.map.tiles[site.tile])) return site.tile;
  const span = new Set(siteSpan(w.map, site)), hub = w.map.start;
  let best = null, bestD = Infinity;
  for (const i of span) {
    for (let e = 0; e < 6; e++) {
      const n = neighbor(w.map, w.map.tiles[i], e);
      if (!n || span.has(n.idx) || !isWalkable(w, n)) continue;
      const d = hexDist(n, hub);
      if (d < bestD || (d === bestD && n.idx < best)) { best = n.idx; bestD = d; }
    }
  }
  return best;
}

/** แคชเส้นทางของโลก : เก็บเป็นคุณสมบัติที่ไม่ enumerate บน w (serialize/hashWorld มองไม่เห็น · deserialize สร้างใหม่เอง)
 *  { routes: Map(from*65536+to → array|null), sites: Set(idx ช่องที่มีอาคาร), bridges: Set(idx สะพานที่เสร็จ), walls: Set(index ขอบที่ปิดข้างทางธรรมชาติ), paved: Set(idx ช่องของทางธรรมชาติ), scaffolds: Map(index ขอบผาที่เปิดแล้ว → ต้นทุนเพิ่มของก้าว · นั่งร้าน scaffoldStep ทางธรรมชาติ trailStep · ขอบเดียวมีสองแบบ = ต่ำกว่า), n: จำนวน site ตอนสร้าง } */
function openEdge(edges, edge, cost) {
  const old = edges.get(edge);
  if (old === undefined || cost < old) edges.set(edge, cost);
}
/** ทางธรรมชาติขึ้นเขา : ช่องของทางตั้งแต่ช่องที่สองยกสูงจากพื้น จึงเข้าออกได้เฉพาะตามแนวทาง (ช่องก่อน ช่องถัดไป และขอบ face ของช่องสุดท้าย) ขอบอื่นปิด */
function wallTrail(map, walls, trail) {
  trail.tiles.forEach((idx, i) => {
    if (!i) return;
    for (let e = 0; e < 6; e++) {
      const n = neighbor(map, map.tiles[idx], e);
      const open = !n || n.idx === trail.tiles[i - 1] || n.idx === trail.tiles[i + 1] || (i === trail.tiles.length - 1 && e === trail.face);
      if (!open) walls.add(edgeIndex(map, idx, e));
    }
  });
}
function routeCache(w) {
  let c = w._routeCache;
  if (c && c.n === w.sites.length) return c;
  c = { routes: new Map(), sites: new Set(), bridges: new Set(), scaffolds: new Map(), walls: new Set(), paved: new Set(), n: w.sites.length };
  for (const s of w.sites) {
    c.sites.add(s.tile);
    if (s.stage === STAGE_DONE && !s.cancelled && BUILDINGS[s.type].climbs && s.face >= 0) openEdge(c.scaffolds, edgeIndex(w.map, s.tile, s.face), MOVE.scaffoldStep);
    if (s.stage === STAGE_DONE && BUILDINGS[s.type].enablesCrossing) for (const i of siteSpan(w.map, s)) c.bridges.add(i);
  }
  for (const t of w.map.trails || []) {   // ทางธรรมชาติขึ้นเขา : เปิดขอบปลายทาง ปิดขอบข้างทาง ช่องของทางไม่ให้ใครยืนเล่น/ปลูก แต่เดินผ่านได้ปกติ
    openEdge(c.scaffolds, edgeIndex(w.map, t.tiles[t.tiles.length - 1], t.face), MOVE.trailStep);
    wallTrail(w.map, c.walls, t);
    for (const i of t.tiles) { c.sites.add(i); c.paved.add(i); }
  }
  Object.defineProperty(w, '_routeCache', { value: c, enumerable: false, writable: true, configurable: true });
  return c;
}

/** ล้างแคชเส้นทาง (เรียกทุกเช้า และเมื่ออาคารเปลี่ยนโดยจำนวนไม่เปลี่ยน เช่น สะพานเสร็จ) */
export function clearRouteCache(w) { if ('_routeCache' in w) w._routeCache = null; }

/** ช่องนี้เดินได้ไหม : ไม่ใช่ช่อง MOVE.blocked เว้นแต่มีสะพานที่เสร็จแล้วบนช่องนั้น */
export const isWalkable = (w, t) => !!t && (!MOVE.blocked.includes(t.type) || routeCache(w).bridges.has(t.idx));
/** ก้าวจากช่อง a ไป b (ติดกัน) ได้ไหม ในแง่ผา : ไม่ใช่ผา หรือขอบนั้นมีนั่งร้านเสร็จแล้ว (ไม่ดูว่า b เดินได้ไหม) */
export function canStep(w, a, b) {
  const c = routeCache(w), edge = edgeBetween(w.map, a, b);
  return (!isCliff(a, b) || c.scaffolds.has(edge)) && !c.walls.has(edge);
}
/** ช่องที่มีอาคารตั้งอยู่ไหม */
export const hasSite = (w, t) => routeCache(w).sites.has(t.idx);

// ====================== เดินอิสระของตัวฉัน (PATH_B.walk) ======================
/** ทิศจากกลางช่องไปเพื่อนบ้าน e (E SE SW W NW NE) เป็นเวกเตอร์หน่วยบนพื้นโลก */
const EDGE_OUT = Object.freeze([[1, 0], [0.5, ROW], [-0.5, ROW], [-1, 0], [-0.5, -ROW], [0.5, -ROW]]);
/** ตัวฉันยืนช่องนี้ได้ไหม : เดินได้ตามปกติ หรือลุยได้ */
const canWade = (w, t) => !!t && (isWalkable(w, t) || PATH_B.walk.wade.includes(t.type));
/** ตัวฉันข้ามขอบนี้ได้ไหม : เดินได้ตามปกติ หรือปีนได้ (ต่างระดับไม่เกิน climbMax · รวมข้างทางขึ้นเขา) */
const canClimb = (w, a, b) => canStep(w, a, b) || Math.abs(a.h - b.h) <= PATH_B.walk.climbMax;
/** ช่องติดกันที่เดินอิสระเข้าไม่ได้ : 'wall' (ผาสูงเกินปีน ขอบแผนที่) | 'fog' (ยังไม่เคยเห็น) | null */
function shutBy(w, t, n) {
  if (!n || !canWade(w, n) || !canClimb(w, t, n)) return 'wall';
  return w.vis[n.idx] ? null : 'fog';   // ขอบหมอก (VIS_EDGE) มองเห็นแล้ว จึงขึ้นไปยืนได้ แต่ไม่เปิดหมอกต่อ
}
/** ก้าวย่อยหนึ่งก้าว : กันที่ขอบช่องที่ปิด ดันออกจากวงอาคาร · เริ่มในที่ขวางอยู่แล้ว = ออกได้อย่างเดียว */
function slideOnce(w, b, sx, sz, solids, body) {
  const t = w.map.tiles[b.at], cx = t.px * S3, cz = t.py * S3, lim = S3 / 2 - body;
  let x = b.x + sx, z = b.z + sz;
  for (const s of solids) {
    const ox = b.x - s.x, oz = b.z - s.z, keep = Math.min(s.r, Math.sqrt(ox * ox + oz * oz)), dx = x - s.x, dz = z - s.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < keep && d > 1e-6) { x = s.x + (dx / d) * keep; z = s.z + (dz / d) * keep; }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let e = 0; e < 6; e++) {
      const [ux, uz] = EDGE_OUT[e], far = (x - cx) * ux + (z - cz) * uz, over = far - Math.max(lim, (b.x - cx) * ux + (b.z - cz) * uz);
      const shut = over > 0 && shutBy(w, t, neighbor(w.map, t, e));
      if (!shut) continue;
      if (shut === 'fog') b.fog = true;
      x -= ux * over; z -= uz * over;
    }
  }
  const to = tileAtPoint(w.map, x / S3, z / S3);
  if (!to || (to.idx !== t.idx && (hexDist(to, t) > 1 || shutBy(w, t, to)))) return false;
  b.x = x; b.z = z;
  if (to.idx !== t.idx) { b.path.push(to.idx); b.at = to.idx; }
  return true;
}
/** ความเร็วที่จุดนี้ : อยู่ชิดขอบที่ต่างระดับ = กำลังปีน */
function climbPace(w, b) {
  const t = w.map.tiles[b.at], { climbBand, climbSlow, climbMax, wadeSlow } = PATH_B.walk;
  let pace = isWalkable(w, t) ? 1 : wadeSlow;
  for (let e = 0; e < 6; e++) {
    const n = neighbor(w.map, t, e), up = canWade(w, n) ? Math.abs(n.h - t.h) : 0;
    if (up && (b.x - t.px * S3) * EDGE_OUT[e][0] + (b.z - t.py * S3) * EDGE_OUT[e][1] > S3 / 2 - climbBand) pace = Math.min(pace, climbSlow[Math.min(up, climbMax)]);
  }
  return pace;
}
/** ทางปีนสั้นที่สุดจากช่อง from ไปช่องที่ชาวบ้านเดินถึงและพ้นขอบหมอก : [idx ...] (ไม่รวม from) · อยู่ในที่เดินถึงแล้ว = [] */
export function climbHome(w, from) {
  const reach = reachFromStart(w), prev = new Map([[from, -1]]), queue = [from];
  for (const at of queue) {
    if (reach[at] && w.vis[at] === VIS_SEEN) { const out = []; for (let i = at; i !== from; i = prev.get(i)) out.unshift(i); return out; }
    for (let e = 0; e < 6; e++) {
      const n = neighbor(w.map, w.map.tiles[at], e);
      if (n && !prev.has(n.idx) && canWade(w, n) && canClimb(w, w.map.tiles[at], n)) { prev.set(n.idx, at); queue.push(n.idx); }
    }
  }
  return [];
}
/** เดินจาก (x, z) ในช่อง at ไป (dx, dz) แบบไถลตามสิ่งกีดขวาง → { x, z, at, path : ช่องที่ก้าวเข้าตามลำดับ, fog } · solids = [{ x, z, r }] */
export function slideBody(w, { x, z, at }, dx, dz, solids, { body, subStep }) {
  const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / subStep)), b = { x, z, at, path: [], fog: false };
  for (let i = 0; i < n; i++) { const k = climbPace(w, b) / n; if (!slideOnce(w, b, dx * k, dz * k, solids, body)) break; }
  return b;
}

// ====================== ความสึกของทาง (DESIGN 5) ======================
/** ชื่อระดับความสึกเรียงจากน้อยไปมาก (ตรงกับคีย์ของ WEAR และ MOVE.wearMult) */
const WEAR_LEVELS = ['faint', 'dirt', 'packed'];
/** w.steps เก็บใน Uint16 จึงเก็บเป็นหน่วยย่อย (น้ำหนักก้าว × STEP_SCALE ปัดเป็นจำนวนเต็ม) ไม่ให้เศษของเด็ก 0.5 หาย */
const STEP_SCALE = 4;

/** index ขอบของช่อง idx ข้ามทิศ e : ขอบ E SE SW (e 0..2) เป็นของช่องนี้ · W NW NE (e 3..5) เป็นของเพื่อนบ้านที่ทิศตรงข้าม → a→b กับ b→a ได้ index เดียวกัน */
export function edgeIndex(map, idx, e) {
  if (e < 3) return idx * 3 + e;
  const nb = neighbor(map, map.tiles[idx], e);
  return nb ? nb.idx * 3 + (e - 3) : -1;
}

/** index ขอบระหว่างช่องติดกัน a กับ b (ไม่ติดกัน = -1) */
export function edgeBetween(map, a, b) {
  for (let e = 0; e < 6; e++) if (neighbor(map, a, e)?.idx === b.idx) return edgeIndex(map, a.idx, e);
  return -1;
}

/** ระดับความสึกของขอบ (ค่า W) : null (ไม่มี) | 'faint' | 'dirt' | 'packed' */
export function wearLevel(value) {
  let level = null;
  for (const name of WEAR_LEVELS) if (value >= WEAR[name]) level = name;
  return level;
}

/** บันทึกก้าวข้ามขอบ a→b ของวันนี้ (kind = ชนิดตาม WEAR.step : adult child elder cart animal) · a, b ต้องเป็นช่องติดกัน */
export function addStep(w, a, b, kind) {
  const edge = edgeBetween(w.map, a, b);
  if (edge >= 0) w.steps[edge] += Math.round((WEAR.step[kind] ?? 0) * STEP_SCALE);
}

const seasonOfTick = (tick) => {
  const season = Math.floor(tick / GAME_META.ticksPerDay / GAME_META.daysPerSeason);
  return SEASONS[season % GAME_META.seasonsPerYear].id;
};

/** งานเช้า : W += ก้าวของเมื่อวาน − (regrowBase[ฤดู] + regrowRate × W) · ตัดให้อยู่ 0..max · ล้าง steps · เพิ่ม rev.wear ถ้าค่าใดเปลี่ยน */
export function settleWear(w) {
  const base = WEAR.regrowBase[seasonOfTick(w.tick)];
  let changed = false;
  for (let i = 0; i < w.wear.length; i++) {
    const old = w.wear[i];
    const next = Math.min(WEAR.max, Math.max(0, old + w.steps[i] / STEP_SCALE - (base + WEAR.regrowRate * old)));
    w.steps[i] = 0;
    if (next !== old) { w.wear[i] = next; changed = true; }
  }
  if (changed) w.rev.wear += 1;
}

/** ตัวคูณต้นทุนของขอบ edge (ทางสึกเดินถูกลง) */
const wearMultOf = (w, edge) => (edge >= 0 && MOVE.wearMult[wearLevel(w.wear[edge])]) || 1;

/** ต้นทุนก้าวจาก a ไป b (ช่องติดกัน) · ช่องอาคารแพงเว้นแต่เป็นปลายทาง · คูณ MOVE.wearMult ตามความสึกของขอบ · edge ใส่มาเมื่อรู้แล้ว (ไม่ใส่ = หาเอง) */
export function stepCost(w, a, b, isGoal, edge = edgeBetween(w.map, a, b)) {
  const base = !isGoal && hasSite(w, b) && !routeCache(w).paved.has(b.idx) ? MOVE.siteTile : MOVE.terrain[b.type] ?? 1;
  return (base + MOVE.climbPerLevel * Math.abs(b.h - a.h)) * wearMultOf(w, edge);
}

/** คิว priority แบบ binary heap (อาร์เรย์ขนาน f/i · ไม่สร้าง object ต่อรายการ) : เรียง f แล้ว idx (ผลคงที่ทุกรอบ) */
const heapBefore = (h, a, b) => h.f[a] < h.f[b] || (h.f[a] === h.f[b] && h.i[a] < h.i[b]);
function heapSwap(h, a, b) {
  const f = h.f[a], i = h.i[a];
  h.f[a] = h.f[b]; h.i[a] = h.i[b];
  h.f[b] = f; h.i[b] = i;
}
function heapPush(h, f, idx) {
  h.f.push(f);
  h.i.push(idx);
  for (let k = h.f.length - 1; k > 0;) {
    const p = (k - 1) >> 1;
    if (!heapBefore(h, k, p)) break;
    heapSwap(h, p, k);
    k = p;
  }
}
/** ดึงรายการแรกออก · คืน idx ของมัน */
function heapPop(h) {
  const top = h.i[0], lastF = h.f.pop(), lastI = h.i.pop();
  if (h.f.length) {
    h.f[0] = lastF;
    h.i[0] = lastI;
    for (let k = 0; ;) {
      let m = k;
      const c1 = 2 * k + 1, c2 = c1 + 1, n = h.f.length;
      if (c1 < n && heapBefore(h, c1, m)) m = c1;
      if (c2 < n && heapBefore(h, c2, m)) m = c2;
      if (m === k) break;
      heapSwap(h, m, k);
      k = m;
    }
  }
  return top;
}

/** พื้นที่ทำงานของ A* ใช้ซ้ำข้ามการค้นหา (ตัวนับรอบแทนการล้างอาร์เรย์) : g = ต้นทุนสะสม · prev = ช่องก่อนหน้า · seen[idx] = รอบที่ g ถูกตั้ง */
const scratch = { n: 0, g: null, prev: null, seen: null, round: 0 };
function scratchFor(n) {
  if (scratch.n !== n) Object.assign(scratch, { n, g: new Float64Array(n), prev: new Int32Array(n), seen: new Uint32Array(n), round: 0 });
  scratch.round += 1;
  return scratch;
}

const cliffTables = new WeakMap();
/** ตารางผา : [idx * 6 + e] = 1 เมื่อขอบทิศ e ของช่อง idx เป็นผา (สร้างครั้งเดียวต่อแผนที่) */
function cliffTable(map) {
  let t = cliffTables.get(map);
  if (!t) {
    const nb = neighborTable(map);
    t = new Uint8Array(map.tiles.length * 6);
    for (const tile of map.tiles) for (let e = 0; e < 6; e++) { const ni = nb[tile.idx * 6 + e]; if (ni >= 0 && isCliff(tile, map.tiles[ni])) t[tile.idx * 6 + e] = 1; }
    cliffTables.set(map, t);
  }
  return t;
}
const neighborTables = new WeakMap();
/** ตารางเพื่อนบ้าน : [idx * 6 + e] = idx ของเพื่อนบ้านทิศ e หรือ -1 (สร้างครั้งเดียวต่อแผนที่) */
function neighborTable(map) {
  let t = neighborTables.get(map);
  if (!t) {
    t = new Int32Array(map.tiles.length * 6);
    for (const tile of map.tiles) for (let e = 0; e < 6; e++) t[tile.idx * 6 + e] = neighbor(map, tile, e)?.idx ?? -1;
    neighborTables.set(map, t);
  }
  return t;
}

/** ช่องที่เดินถึงจากจุดเริ่ม (map.start) : Uint8Array 1 = ถึง · เดินกว้าง (BFS) ตามกติกาเดียวกับ search (ช่องปิด สะพาน ผา นั่งร้าน) · แคชไว้กับ routeCache จึงใหม่ทุกครั้งที่ล้างแคช */
export function reachFromStart(w) {
  const c = routeCache(w);
  if (c.reach) return c.reach;
  const tiles = w.map.tiles, nb = neighborTable(w.map), cliffs = cliffTable(w.map), { bridges, scaffolds, walls } = c, reach = new Uint8Array(tiles.length), queue = [w.map.start.idx];
  reach[queue[0]] = 1;
  for (let k = 0; k < queue.length; k++) {
    const cur = queue[k];
    for (let e = 0; e < 6; e++) {
      const ni = nb[cur * 6 + e];
      if (ni < 0 || reach[ni] || (MOVE.blocked.includes(tiles[ni].type) && !bridges.has(ni))) continue;
      const edge = e < 3 ? cur * 3 + e : ni * 3 + (e - 3);
      if ((cliffs[cur * 6 + e] === 1 && !scaffolds.has(edge)) || walls.has(edge)) continue;
      reach[ni] = 1;
      queue.push(ni);
    }
  }
  c.reach = reach;
  return reach;
}

/** A* : blocked (Set ของ idx · ไม่บังคับ) = ช่องที่ผ่านไม่ได้เพิ่มจากช่องที่เดินไม่ได้ตามปกติ (ศัตรูหลบกำแพงและรัศมีกองไฟ) */
function search(w, from, to, blocked = null) {
  const tiles = w.map.tiles, goal = tiles[to], { g, prev, seen, round } = scratchFor(tiles.length), open = { f: [], i: [] };
  const nb = neighborTable(w.map), cliffs = cliffTable(w.map), { bridges, scaffolds, walls } = routeCache(w);
  g[from] = 0;
  seen[from] = round;
  heapPush(open, hexDist(tiles[from], goal) * MIN_STEP, from);
  while (open.f.length) {
    const cur = heapPop(open);
    if (cur === to) break;
    const t = tiles[cur];
    for (let e = 0; e < 6; e++) {
      const ni = nb[cur * 6 + e];
      if (ni < 0) continue;
      const n = tiles[ni];
      if ((MOVE.blocked.includes(n.type) && !bridges.has(ni)) || (blocked && blocked.has(ni))) continue;
      const edge = e < 3 ? cur * 3 + e : ni * 3 + (e - 3), isCliffEdge = cliffs[cur * 6 + e] === 1;
      if ((isCliffEdge && !scaffolds.has(edge)) || walls.has(edge)) continue;   // ผา : ข้ามได้เฉพาะขอบที่เปิดแล้ว (นั่งร้านหรือทางลาดเสร็จ)
      const cost = g[cur] + stepCost(w, t, n, ni === to, edge) + (isCliffEdge ? scaffolds.get(edge) : 0);
      if (seen[ni] === round && cost >= g[ni]) continue;
      g[ni] = cost;
      seen[ni] = round;
      prev[ni] = cur;
      heapPush(open, cost + hexDist(n, goal) * MIN_STEP, ni);
    }
  }
  if (seen[to] !== round) return null;
  const path = [to];
  for (let at = to; at !== from;) { at = prev[at]; path.push(at); }
  return path.reverse();
}

/** ช่องหนึ่งเดินถึงจากจุดเริ่ม อีกช่องไม่ถึง (คนละฝั่งน้ำ/บนผา) = ไม่มีทางแน่นอน ไม่ต้องค้น A* ทั้งแผนที่ · ก้าวทุกแบบเดินกลับได้ ยกเว้นต้นทางบนช่องปิด จึงไม่ตัดกรณีนั้น */
const splitLand = (w, from, to) => { const reach = reachFromStart(w); return reach[from] !== reach[to] && isWalkable(w, w.map.tiles[from]); };

/** เส้นทางจากช่อง from ไปช่อง to (idx) : array ของ idx รวมต้นทางและปลายทาง ทุกก้าวเป็นช่องติดกัน · ไปไม่ได้ = null
 *  ผลถูกแคชต่อคู่ (from, to) จนกว่าจะล้าง (ทุกเช้า) · ห้ามแก้ array ที่ได้ · mover สงวนไว้ (ตอนนี้ทุกคนใช้ต้นทุนเดียวกัน) */
export function findRoute(w, from, to, mover) {
  void mover;
  const c = routeCache(w), key = from * KEY_SPACE + to;
  if (c.routes.has(key)) return c.routes.get(key);
  const goal = w.map.tiles[to];
  const r = from === to ? [from] : isWalkable(w, goal) && !splitLand(w, from, to) ? search(w, from, to) : null;
  c.routes.set(key, r);
  return r;
}

/** เส้นทางที่เลี่ยงช่อง blocked (Set ของ idx) · ไม่แคช · ช่องปลายทางที่ถูกกั้น = null · ใช้กับศัตรู (กำแพงหิน รัศมีกองไฟ) */
export function findRouteAvoiding(w, from, to, blocked) {
  const goal = w.map.tiles[to];
  if (from === to) return [from];
  return isWalkable(w, goal) && !blocked.has(to) ? search(w, from, to, blocked) : null;
}

// ====================== หมอก (DESIGN 9) ======================
/** ความหนาของขอบหมอก (ช่อง) นอกรัศมีที่เห็น · ไม่อยู่ใน gameDb */
export const FOG_FRINGE = 1;
const VIS_SEEN = 1, VIS_EDGE = 2;

/** ช่องในระยะ r ของช่อง c (รวมตัวเอง) เรียงตาม idx : วนเฉพาะกรอบรอบช่อง ไม่วนทั้งแผนที่ */
export function tilesWithin(map, c, r) {
  const out = [];
  for (let y = Math.max(0, c.y - r); y <= Math.min(map.h - 1, c.y + r); y++) {
    for (let x = Math.max(0, c.x - r - 1); x <= Math.min(map.w - 1, c.x + r + 1); x++) {
      const t = map.tiles[y * map.w + x];
      if (hexDist(t, c) <= r) out.push(t);
    }
  }
  return out;
}

/** เปิดหมอกรอบช่อง idx รัศมี radius : ช่องในรัศมี = 1 (เห็น) · วงขอบถัดไปที่ยังเป็น 0 = 2 · เพิ่ม rev.vis เมื่อมีช่องเปลี่ยน · คืน true เมื่อเปลี่ยน */
export function revealAround(w, idx, radius) {
  const c = w.map.tiles[idx], reach = radius + FOG_FRINGE;
  let changed = false;
  for (let y = c.y - reach; y <= c.y + reach; y++) {
    for (let x = c.x - reach - 1; x <= c.x + reach + 1; x++) {
      const t = tileAt(w.map, x, y), d = t ? hexDist(t, c) : Infinity;
      if (d > reach) continue;
      const want = d <= radius ? VIS_SEEN : VIS_EDGE;
      if (w.vis[t.idx] === VIS_SEEN || (w.vis[t.idx] === VIS_EDGE && want === VIS_EDGE)) continue;
      w.vis[t.idx] = want;
      changed = true;
    }
  }
  if (changed) w.rev.vis += 1;
  return changed;
}

/** รัศมีที่คนเห็น : นักสำรวจ = visionRadius ของอาชีพ · คนอื่น = VISION.person */
const personSight = (p) => (p.role === 'scout' ? UNITS.scout.visionRadius : VISION.person);

/** ผู้เล่นพาเดินไปถึงขอบหมอกแล้วปล่อยมือ (p.strolled) : ขากลับไม่เปิดหมอกจนกว่าจะพ้นขอบ (ที่ใหม่เป็นงานของทีมสำรวจ) */
function strollingHome(w, p) {
  if (!p.strolled) return false;
  if (p.role !== 'scout' && !w.town?.team?.members.includes(p.id) && tilesWithin(w.map, w.map.tiles[p.at], personSight(p)).some((t) => w.vis[t.idx] !== VIS_SEEN)) return true;
  delete p.strolled;
  return false;
}
/** ทุก tick : คนที่ย้ายช่องเปิดหมอกรอบตัว (p.seen = ช่องที่เปิดไปล่าสุด) · อาคารที่เสร็จใหม่เปิดรอบตัวครั้งเดียว (s.seen) ตาม visionRadius ของอาคาร ไม่มี = VISION.building */
export function updateFog(w) {
  for (const p of w.people) {
    if (p.seen === p.at && p.sightR === personSight(p)) continue;
    if (!strollingHome(w, p)) revealAround(w, p.at, personSight(p));
    p.seen = p.at;
    p.sightR = personSight(p);
  }
  for (const s of w.sites) {
    if (s.seen || s.stage !== STAGE_DONE || s.cancelled) continue;
    revealAround(w, s.tile, (s.type === START.hub ? HUB.levels[(s.level || 1) - 1].vision : null) ?? BUILDINGS[s.type].visionRadius ?? VISION.building);   // แคมป์ทาวน์ฮอลล์มองไกล (K8)
    s.seen = true;
  }
}
