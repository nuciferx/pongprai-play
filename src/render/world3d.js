// world3d.js — มุมมอง 3D ของเกมจริง (เปิดด้วย ?view=3d) : interface เดียวกับ createIsoView
// { render(snap, alpha, dtWorld), resize(), focusTile(idx), onTileClick(cb), setPlaceOverlay(o) } · พื้น/ต้นไม้/เวลาวันคืนจาก terrain3d · อาคารจาก buildings3d
// อ่านโลกผ่าน snapshot เท่านั้น · อาคารหนึ่งหลัง = mesh เดียว สร้างใหม่เฉพาะเมื่อกุญแจ site เปลี่ยน
import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, PointsMaterial, Raycaster, RingGeometry, Vector2 } from '../../vendor/three.module.js';
import { BUILDINGS, GAME_META, PATH_B, SUBURB } from '../sim/gameDb.js';
import { S3, TILE_TYPE, hexDist, neighbor, tileAtPoint, tileHash } from '../sim/map.js';
import { CAM, createMist } from './camera3d.js';
import { buildGridGeometry, createTerrain3d, groundAt, groundOn, suburbPaving } from './terrain3d.js';
import { railStand, roadSlumps, slumpAt, slumpGeometry, CROPS_URL, FLAME_WHEN, ITEM_MODEL, MODELS_URL, MODEL_OF, PROPS_URL, RES_URL, campGeometry, modelGeometry, createOrchard, createPlot, createSowField, createWorkGear, fireSpot, gardenStand, isFire, isVillageFire, oreGeometry, oreKey, pileGeometry, pileKey, siteFlames, siteGeometry, siteKey, streetFurniture, streetSign, tickFields, windowGeometry } from './buildings3d.js';
import { MODEL_SCALE, POSE, createActors, lerp, loadActorModels, mulberry32 } from './rig3d.js';
import { SEEN, pathGeometry, wornPlazas } from './textures3d.js';
import { createCampfire, createFlames, createWeather3d } from './weather3d.js';

/** zoomParam / focusParam / crispParam = พารามิเตอร์ URL ของหน้าตรวจภาพ (?zoom=N ?focus=x,y ?crisp=1 เริ่มที่โหมดเต็มความละเอียด) · dragPx = ระยะลาก (พิกเซล) ที่ยังนับเป็นคลิก · tilt = มุมก้มเริ่มต้น */
const VIEW = Object.freeze({ dragPx: 5, touchDragPx: 16, tilt: 40, maxDt: 0.1, zoomParam: 'zoom', focusParam: 'focus', crispParam: 'crisp' });
/** โหมดวางอาคาร (R3) : สีเส้นขอบช่อง ok = วางได้ · no = วางไม่ได้ (จาง) · cur = ช่องที่เลือกไว้ · เงาอาคาร ghostOk/ghostNo · inset lift = ย่อและยกเส้น */
const PLACE = Object.freeze({ zone: '#6FE05A', zoneCan: '#56723F', zoneInset: 0.72, ok: '#B8F0A6', no: '#8A4A40', cur: '#F6D27A', ghostOk: '#A8FFA0', ghostNo: '#FF7A66', ghostOpacity: 0.6, inset: 0.9, lift: 0.07 });
const BEACON = Object.freeze({ color: '#FFE190', height: 5, radius: 0.72, scaleMax: 4, pulse: 2.8 });
const PIONEER = Object.freeze({ person: '#F2C14E', home: '#E8A838', order: '#6ED39A', pulse: 3.2, lift: 0.055 });
const DAY_MIN = 24 * 60;
/** งานในแปลงผักข้างบ้าน (pose work:garden_<งาน> จาก sim) */
const GARDEN_TASK = 'garden_';
const PRIMARY = 0;
/** ที่นอนรอบกองไฟของคนไม่มีเตียง (หน่วยโมเดล) : นอนเป็นวง เท้าห่างไฟ ring หัวชี้ออก วงละ n คน · row = ระยะวงถัดไป
 *  front = จำนวนที่ต่อวงของแคมป์กลางทุกระดับ : เตาอยู่หน้าแคมป์ จึงนอนเฉพาะครึ่งหน้า (+x ถึง +z) ไม่ทับเต็นท์หรือผนังหลัง */
const BEDS = Object.freeze({ ring: 1.5, row: 1.15, n: 8, front: 4 });
/** ไฟริมทาง : เฉพาะทางสายหลักในหมู่บ้าน = ช่องที่ผลรวมความสึกของ 6 ขอบ ÷ WEAR.packed ถึง from (ทางผ่านที่สองขอบเลยระดับทางดินไปแล้ว) และอยู่ห่างบ้านหรือกองไฟไม่เกิน town ช่อง
 *  เลือกช่องสึกมากก่อน เว้นห่างกัน gap ช่อง ห่างกองไฟ fireGap ช่อง ไม่เกิน max ต้น · จุดเฉพาะช่วงมืดของ sim (snap.clock.dark : ช่วงเดียวกับที่กองไฟติด) กลางวันเหลือแต่เสา
 *  เป็นภาพอย่างเดียว (sim ไม่รู้จัก : ไม่ไล่สัตว์ ไม่ใช้ไม้) · off = เยื้องจากกลางช่อง · post = [ครึ่งกว้าง, สูง] · cup = ถ้วยไฟบนยอด [ครึ่งกว้าง, สูง] · flame = ความกว้างเปลว
 *  pool = วงแสงบนพื้น [รัศมี, ความสว่าง, จำนวนซี่] */
const LAMP = Object.freeze({ from: 1.2, town: 3, gap: 3, fireGap: 2, max: 12, off: 0.42, post: [0.022, 0.5], cup: [0.05, 0.05], wood: '#6B4A2E', iron: '#3A3A40', flame: 0.2, pool: [0.95, 0.38, 20], glow: '#FF9A40', lift: 0.04, salt: 23 });
/** แสงไฟในบ้าน (?win=warm) : ไล่สีในบานเดียวกัน low = ขอบล่างใกล้เตา · high = ขอบบนสีถ่านคุ · fadeFrom = ระดับแสงกองไฟ (look.fire) ที่เริ่มเห็น · opacity = ความทึบตอนมืดสนิท */
const WINDOW = Object.freeze({ param: 'win', warm: 'warm', fadeFrom: 0.5, opacity: 0.94, low: '#FF9430', high: '#B23A0C' });

const tileCenter = (t) => [t.px * S3, t.py * S3];

/** สะพาน : ทอดจากตลิ่งถึงตลิ่งตามแถวของช่องน้ำ (siteSpan ของ sim = ช่องน้ำทั้งแถว) · ต่อชิ้นโมเดลของเจ้าของเกมซ้ำ (พื้นกลาง ตอม่อ ราว เสากลาง) ให้ยาวพอ
 *  step = ระยะเดินหาตลิ่ง · land = ตลิ่งต้องสูงกว่าผิวน้ำเท่านี้ · reach = ระยะหาตลิ่งสูงสุดจากช่องน้ำริม · bite = พื้นสะพานยื่นเข้าตลิ่ง · lift = พื้นสูงกว่าตลิ่ง
 *  bed = ตอม่อจมใต้ผิวน้ำ · inset = ราวและเสาปลายหดจากปลายพื้น · walk = ครึ่งกว้างที่คนเดินบนพื้นสะพาน · ชิ้นโมเดล : deck พื้น · pile ตอม่อ (ใช้คู่ฝั่ง −z เป็นแบบ) · rail ราว · post เสากลาง */
const BRIDGE = Object.freeze({
  step: 0.05, land: 0.3, reach: 3, bite: 0.28, lift: 0.03, bed: 0.4, inset: 0.06, walk: 0.34,
  deck: 'deck_mid', pile: /^piling_.*_-/, pileSkip: /^piling_/, rail: /^rail_/, post: /^post_mid_/,
});

/** ปลายสะพานของแถว : เดินจากช่องน้ำริม x0 ไปทาง dir จนเจอตลิ่ง (ไม่ใช่ลำธาร และสูงกว่าผิวน้ำ land) แล้วยื่นเข้าไปอีก bite · ไม่เจอ = ปลาย reach */
function bridgeEnd(snap, x0, z, dir, water) {
  for (let d = 0; d <= BRIDGE.reach; d += BRIDGE.step) {
    const g = groundAt(snap, x0 + dir * d, z);
    if (g.tile.type === TILE_TYPE.stream || g.y < water + BRIDGE.land) continue;
    const x = x0 + dir * (d + BRIDGE.bite);
    return { x, y: Math.max(g.y, groundAt(snap, x, z).y) };
  }
  return { x: x0 + dir * BRIDGE.reach, y: water + BRIDGE.land };
}

/** ช่วงสะพาน (หน่วยโลก) : a = ปลายฝั่งบ้าน (x น้อย) · b = ปลายอีกฝั่ง · z = แนวแถว · water = ผิวน้ำ */
function bridgeSpan(snap, tile) {
  const row = snap.map.tiles.filter((u) => u.y === tile.y && u.type === TILE_TYPE.stream).map((u) => tileCenter(u)[0]);
  const z = tileCenter(tile)[1], lo = Math.min(...row), hi = Math.max(...row), water = groundAt(snap, lo, z).y;
  return { a: bridgeEnd(snap, lo, z, -1, water), b: bridgeEnd(snap, hi, z, 1, water), z, water };
}

/** กล่องของชิ้นโมเดล (หน่วยโลกหลังย่อ) */
function partBox(part) {
  const b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < part.pos.length; i++) { const k = i % 3, v = part.pos[i] * MODEL_SCALE; b.lo[k] = Math.min(b.lo[k], v); b.hi[k] = Math.max(b.hi[k], v); }
  return b;
}

/** geometry สะพาน (พิกัดเทียบ pose : แกน z ตามแนวข้าม · y = 0 ที่ pose.y) : ขั้นโครง = ตอม่อ · ขั้นมุง = ตอม่อ + พื้นไล่จากฝั่งบ้านตาม progress · เสร็จ = ครบพร้อมราว */
function bridgeGeometry(model, site, span, poseY) {
  const P = model.parts, L = span.b.x - span.a.x, deck = partBox(P[BRIDGE.deck]), seg = deck.hi[2] - deck.lo[2];
  const n = Math.max(1, Math.round(L / seg)), k = L / (n * seg), top = (z) => span.a.y + ((span.b.y - span.a.y) * (z + L / 2)) / L + BRIDGE.lift - poseY;
  const onDeck = (zc, kz = 1) => (x, y, z) => [x, y - deck.hi[1] + top(zc + z * kz), zc + z * kz];
  const mid = (i) => -L / 2 + ((i + 0.5) * L) / n, shown = site.stage === 'framing' ? 0 : site.stage === 'finishing' ? Math.ceil(n * site.progress) : n;
  const joints = (n > 1 ? Array.from({ length: n - 1 }, (_, j) => -L / 2 + ((j + 1) * L) / n) : [0]).filter((z) => span.water + BRIDGE.land > groundAt(span.snap, span.mx + z, span.z).y);
  const pile = (name) => { const b = partBox(P[name]), cz = (b.lo[2] + b.hi[2]) / 2, bot = span.water - BRIDGE.bed - poseY;
    return joints.map((zj) => (x, y, z) => [x, bot + ((y - b.lo[1]) / (b.hi[1] - b.lo[1])) * (top(zj) + b.hi[1] - deck.hi[1] - bot), zj + z - cz]); };
  const done = site.stage === 'done', half = L / 2 - BRIDGE.inset;
  const railFit = (name) => { const b = partBox(P[name]), r = half / b.hi[2]; return [(x, y, z) => [x, y - deck.hi[1] + top(z * r), z * r]]; };
  const posts = [...Array.from({ length: n }, (_, i) => mid(i)), -half, half].map((zc) => onDeck(zc));
  const place = (name) => {
    if (name === BRIDGE.deck) return Array.from({ length: shown }, (_, i) => onDeck(mid(i), k));
    if (BRIDGE.pile.test(name)) return pile(name);
    if (BRIDGE.rail.test(name)) return done ? railFit(name) : [];
    if (BRIDGE.post.test(name)) return done ? posts : [];
    return [];
  };
  return modelGeometry(model, { timber: site.stage === 'framing', damaged: site.damaged, place });
}

/** ท่าวางสะพาน : กลางช่วงตลิ่งถึงตลิ่ง หันแกน z ไป +x · ยังไม่เริ่มโครง (ปักหมุด/ถาง) = ที่ปลายฝั่งบ้าน */
function bridgePose(snap, tile, stage) {
  const sp = bridgeSpan(snap, tile), early = stage === 'planned' || stage === 'clearing';
  if (early) return { x: sp.a.x, z: sp.z, y: sp.a.y, yaw: Math.PI / 2, stretch: 1, span: null };
  return { x: (sp.a.x + sp.b.x) / 2, z: sp.z, y: (sp.a.y + sp.b.y) / 2, yaw: Math.PI / 2, stretch: 1, span: { ...sp, snap, mx: (sp.a.x + sp.b.x) / 2 } };
}

/** ความสูงพื้นสะพานที่จุด (x, z) ถ้าอยู่บนพื้นสะพานที่เสร็จแล้ว (null = ไม่อยู่) · decks = รายการช่วงจาก bridgeSpan */
function deckHeight(decks, x, z) {
  for (const d of decks.values()) {
    if (Math.abs(z - d.z) > BRIDGE.walk || x < d.a.x || x > d.b.x) continue;
    return d.a.y + ((d.b.y - d.a.y) * (x - d.a.x)) / (d.b.x - d.a.x) + BRIDGE.lift;
  }
  return null;
}

/** อาคารหันเข้าผนัง (site.face) : back = ระยะจากจุดกำเนิดโมเดลถึงส่วนที่ต้องชิดผนัง ลบด้วยระยะที่ผนังที่วาดจริงอยู่ลึกกว่าจุดที่ groundAt เริ่มยก (นั่งร้านตั้งจากภาพ seed 9)
 *  back null = ไม่เลื่อน วางกลางช่องแค่หันเข้า (เหมืองมีเนินดินในตัว ใช้ได้ทั้งผนังผาและเนินลาดที่ไม่มีผนัง) · height = ความสูงโมเดลที่ยืดให้ถึงขอบบน (null = ไม่ยืด) · footRise = พื้นสูงขึ้นเท่านี้ถือว่าถึงตีนผนัง · probeStep = ระยะเก็บตัวอย่างพื้น */
const WALL_FIT = Object.freeze({
  cliff_scaffold: { back: 0.3, height: 1.04 }, mine: { back: null, height: null }, quarry: { back: 0.3, height: null },
  footRise: 0.08, probeStep: 0.05,
});

/** เก็บตัวอย่างพื้นจากกลางช่องไปหาช่องที่หันเข้า (site.face) จนพื้นเริ่มยก = ตีนผนัง · เลื่อนโมเดลให้ชิดผนัง หัน +Z เข้าผนัง · นั่งร้านยืดแกน y ให้ยอดถึงพื้นข้างบน */
function wallPose(snap, tile, face, fit) {
  const n = face == null ? null : neighbor(snap.map, tile, face);
  if (!n) return null;
  const [cx, cz] = tileCenter(tile), [nx, nz] = tileCenter(n), len = Math.hypot(nx - cx, nz - cz), ux = (nx - cx) / len, uz = (nz - cz) / len;
  const base = groundAt(snap, cx, cz).y, top = groundAt(snap, nx, nz).y;
  let foot = 0;
  while (foot < len && groundAt(snap, cx + ux * foot, cz + uz * foot).y < base + WALL_FIT.footRise) foot += WALL_FIT.probeStep;
  const shift = fit.back == null ? 0 : Math.max(0, foot - fit.back);
  return { x: cx + ux * shift, z: cz + uz * shift, y: base, yaw: Math.atan2(ux, uz), stretch: fit.height ? Math.max(1, (top - base) / fit.height) : 1 };
}

/** ป้ายแร่ของนักหาแร่ (ป้ายประเมินที่ตีนผา · ป้ายของสายที่เจอ) : เสาไม้ + แผ่นป้ายมีกรอบและหลังคากันฝน + รูปก้อนแร่นูนต่อชนิด + กองหินที่โคนเสา
 *  at = เยื้องจากกลางช่อง · post [ครึ่งกว้าง, สูง] · board [ครึ่งกว้าง, ครึ่งสูง, หนา] · nug = ขนาดก้อนแร่ · ore = [สีก้อน, สีเงาสว่าง] */
const SIGN = Object.freeze({
  at: [0.55, 0.3], post: [0.04, 0.78], board: [0.2, 0.15, 0.035], frame: 0.03, roof: [0.26, 0.035, 0.09], nug: 0.05, gap: 0.19,
  wood: '#6B4A2E', dark: '#4A321F', face: '#E3D3A8', stone: ['#8D9298', '#6F757C'],
  ore: { copper_ore: ['#C8742C', '#F2B56B'], tin_ore: ['#8FA0B2', '#DCE6EE'] },
});
/** ตัวเติมกล่อง : box(สี, x0, y0, z0, x1, y1, z1) ลงใน pos/col */
function boxer(pos, col) {
  const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], TRI = [0, 2, 1, 0, 3, 2];
  return (hex, x0, y0, z0, x1, y1, z1) => {
    const c = new Color(hex).toArray(), v = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const f of FACES) for (const i of TRI) { pos.push(...v(f[i])); col.push(...c); }
  };
}
/** ก้อนแร่ 3 เม็ดนูนบนหน้าป้ายที่ (x, y) : สองเม็ดล่าง หนึ่งเม็ดบน + แต้มสว่าง */
function signNugget(box, res, x, y, z) {
  const [base, hi] = SIGN.ore[res] || [SIGN.wood, SIGN.face], n = SIGN.nug;
  for (const [dx, dy] of [[-n, -n], [n, -n], [0, n * 0.7]]) box(base, x + dx - n, y + dy - n, z, x + dx + n, y + dy + n, z + n);
  box(hi, x - n * 0.5, y + n * 0.9, z + n, x + n * 0.3, y + n * 1.5, z + n * 1.25);
}
function signGeometry(resList) {
  const pos = [], col = [], box = boxer(pos, col), [pw, ph] = SIGN.post, [bw0, bh, bd] = SIGN.board, f = SIGN.frame;
  const bw = Math.max(bw0, (resList.length * SIGN.gap) / 2 + f), by = ph - bh - 0.06, z0 = pw, [rw, rh, rd] = SIGN.roof;
  box(SIGN.wood, -pw, 0, -pw, pw, ph, pw);
  box(SIGN.dark, -bw - f, by - bh - f, z0, bw + f, by + bh + f, z0 + bd * 0.6);
  box(SIGN.face, -bw, by - bh, z0, bw, by + bh, z0 + bd);
  box(SIGN.dark, -Math.max(rw, bw + 0.06), by + bh + f, -rd, Math.max(rw, bw + 0.06), by + bh + f + rh, z0 + rd);
  resList.forEach((res, i) => signNugget(box, res, (i - (resList.length - 1) / 2) * SIGN.gap, by, z0 + bd));
  SIGN.stone.forEach((hex, i) => box(hex, (i ? 0.02 : -0.13), 0, -0.08 + i * 0.07, (i ? 0.14 : 0.01), 0.07 - i * 0.02, 0.05 + i * 0.07));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function sitePose(snap, site) {
  const tile = snap.map.tiles[site.tile], [x, z] = tileCenter(tile);
  if (site.type === 'bridge') return bridgePose(snap, tile, site.stage);
  const fit = site.face != null && WALL_FIT[site.type], wall = fit ? wallPose(snap, tile, site.face, fit) : null;
  if (wall) return wall;
  const n = site.front == null ? null : neighbor(snap.map, tile, site.front);
  const yaw = n ? Math.atan2(n.px - tile.px, n.py - tile.py) : 0;
  return { x, z, y: groundAt(snap, x, z).y, yaw, stretch: 1 };
}

/** ความสูงพื้นเทียบจุดวางของ site (ให้ผืนโคลนและกอข้าวแนบพื้น) */
const groundRel = (snap, p) => (dx, dz) => groundAt(snap, p.x + dx, p.z + dz).y - p.y;

/** จุดวางกองของ (dx, dz จากกลางช่อง) : rel = ความสูงพื้นเทียบจุดวางของ site · ok = พื้นราบบนฝาช่องและไม่ใช่ลำธาร (ไม่ให้กองลอยข้างผา/น้ำ) */
const slotProbe = (snap, p) => (dx, dz) => {
  const g = groundAt(snap, p.x + dx, p.z + dz);
  return { rel: g.y - p.y, ok: g.flat && g.tile.type !== TILE_TYPE.stream };
};

/** createWorld3dView(canvas) → { render, resize, focusTile, onTileClick, setPlaceOverlay({ building, mask, sel } | { zone: { mask, draft, site } }) } */
export function createWorld3dView(canvas) {
  const q = new URLSearchParams(location.search), zoom = Number(q.get(VIEW.zoomParam)) || undefined;
  const view = createTerrain3d(canvas, { tilt: VIEW.tilt, zoom, crisp: q.get(VIEW.crispParam) === '1' });
  const st = { snap: null, models: null, actors: null, meshes: new Map(), signs: new Map(), piles: new Map(), ores: new Map(), fires: new Map(), camps: new Map(), sows: new Map(), decks: new Map(), sleepers: new Map(), sleepTick: -1, mist: null, mistVis: -1, look: null, clickCb: null, ready: false, last: 0, time: 0 };
  const raycaster = new Raycaster();
  const actorMat = view.propMat.clone();   // คน สัตว์ ของในมือ : วัสดุแยกจากอาคาร (สำเนาก่อนแปะ shader ฤดู · หิมะไม่เกาะตัวคน)
  const flames = createFlames(view);   // เปลวเล็กของคบเพลิงและไฟริมทาง (ชุดเดียวทั้งฉาก)
  const weather = createWeather3d(view, q);   // ฤดูและอากาศ (ฝน หิมะ แล้ง น้ำท่วม) · ?wx= ?wxday= บังคับภาพตอนถ่าย

  /** โมเดลอาคาร + กองของ + โมเดลกองทรัพยากร (คีย์ไม่ซ้ำกัน) รวมเป็นก้อนเดียว */
  const siteModels = Promise.all([MODELS_URL, PROPS_URL, RES_URL, CROPS_URL].map((u) => fetch(u).then((r) => r.json()))).then(([b, p, r, c]) => { st.models = { ...c, ...r, ...p, ...b }; return b; }).catch((err) => console.warn('models', err));
  /** คนและสัตว์ : สร้างตัววาดเมื่อโหลดโมเดลเสร็จ (ก่อนนั้นยังไม่วาดคน) */
  const actorEnv = { unit: S3, hash: tileHash, ground: (snap, x, z) => deckHeight(st.decks, x, z) ?? (street?.slumps.length ? slumpAt(street.slumps, x, z).y : null) ?? groundAt(snap, x, z).y, flame: flames.put, sleepSpot, inTent };
  const poses = new Map();
  // รับตำแหน่งหลัง rig3d เกลี่ยด้วย alpha แล้ว รวมจุดยืนทำงานและที่นอนรอบไฟ
  actorEnv.onPersonPose = (id, pos) => { if (id === st.snap.pioneer?.id || id === view.rig.state.personId) poses.set(id, pos); };
  Promise.all([loadActorModels(), siteModels]).then(([m, b]) => {
    for (const name of Object.values(ITEM_MODEL)) if (b?.[name]) m.res[name] = b[name];   // ของมีค่าที่คนแบกใช้โมเดลเดียวกับที่ตั้งในเมือง
    const gear = createWorkGear(view.scene, m, actorMat, { ...actorEnv, fx: createWorkFx(view.scene) });
    st.actors = createActors(view.scene, m, actorMat, { ...actorEnv, gear, treeAt: view.treeAt, setFelling: view.setFelling, markLimbed: view.markLimbed, fieldSpot });
  }).catch((err) => console.warn('actor models', err));

  // ---------- อาคาร ----------
  function dropMesh(id) {
    const m = st.meshes.get(id);
    if (m) { view.scene.remove(m); m.geometry.dispose(); st.meshes.delete(id); }
    st.decks.delete(id);
  }

  /** มุมมองตัวละคร : ระยะจากตัวคนถึงอาคารแรกที่ขวางกล้อง · ยิงย้อนจากกล้องเพราะอาคารมีผิวด้านนอกด้านเดียว */
  view.rig.setBlocked((from, to) => {
    const dir = from.clone().sub(to), far = dir.length(), hits = new Raycaster(to, dir.normalize(), 0, far).intersectObjects([...st.meshes.values()].filter((m) => m.visible), false);
    return hits.length ? far - hits.at(-1).distance : Infinity;
  });

  function putMesh(snap, site) {
    const key = siteKey(site, !!st.models), old = st.meshes.get(site.id);
    if (old && old.userData.key === key) return;
    dropMesh(site.id);
    const p = sitePose(snap, site), model = p.span && st.models && st.models[MODEL_OF.bridge];
    const mesh = new Mesh(model ? bridgeGeometry(model, site, p.span, p.y) : siteGeometry(site, st.models, groundRel(snap, p), slotProbe(snap, p)), view.propMat);
    if (p.span && site.stage === 'done' && !site.damaged) st.decks.set(site.id, p.span);   // คนเดินบนพื้นสะพาน (actorEnv.ground)
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.yaw;
    mesh.scale.y = p.stretch;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.updateMatrixWorld();
    mesh.userData = { key, tile: site.tile, flames: model ? [] : siteFlames(site, st.models).map((f) => ({ ...f, at: mesh.localToWorld(f.at) })) };
    const panes = windows.mat && windowGeometry(site, st.models);
    if (panes) {
      mesh.userData.windows = panes.applyMatrix4(mesh.matrixWorld).attributes.position.array;
      panes.dispose();
    }
    view.scene.add(mesh);
    st.meshes.set(site.id, mesh);
  }

  function dropPile(id) {
    const m = st.piles.get(id);
    if (m) { view.scene.remove(m); m.geometry.dispose(); st.piles.delete(id); }
  }

  /** กองของข้างอาคารตาม site.stock : สร้างใหม่เฉพาะเมื่อกุญแจ (ชนิด/ระดับ) เปลี่ยน · ไม่มีของ = ลบ */
  function syncPile(snap, site) {
    const key = site.paddy ? '' : pileKey(site, !!st.models), old = st.piles.get(site.id);   // นาดำวาดข้าวที่ค้างเป็นฟ่อนบนคันนาเอง (textures3d)
    if (old && old.userData.key === key) return;
    dropPile(site.id);
    if (!key) return;
    const p = sitePose(snap, site), geo = pileGeometry(site, st.models, slotProbe(snap, p));
    if (!geo) return;
    const mesh = new Mesh(geo, view.propMat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData = { key, tile: site.tile };
    view.scene.add(mesh);
    st.piles.set(site.id, mesh);
  }

  function dropOre(tile) {
    const m = st.ores.get(tile);
    if (m) { view.scene.remove(m); m.geometry.dispose(); st.ores.delete(tile); }
  }

  /** กองแร่บนช่องที่นักหาแร่เจอสาย (snap.ore) : สร้างใหม่เมื่อกุญแจเปลี่ยน · สายหมดหรือไม่อยู่ในรายการ = ลบ */
  function syncOres(snap) {
    const live = new Set();
    for (const v of snap.ore || []) {
      const key = oreKey(v, !!st.models), old = st.ores.get(v.tile);
      live.add(v.tile);
      if (old && old.userData.key === key) continue;
      dropOre(v.tile);
      const geo = key && oreGeometry(v, st.models);
      if (!geo) continue;
      const [x, z] = tileCenter(snap.map.tiles[v.tile]), mesh = new Mesh(geo, view.propMat);
      mesh.position.set(x, groundAt(snap, x, z).y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData = { key, tile: v.tile };
      view.scene.add(mesh);
      st.ores.set(v.tile, mesh);
    }
    for (const t of [...st.ores.keys()]) if (!live.has(t)) dropOre(t);
  }

  /** siteKey รวมระดับแคมป์และสถานะโหลดโมเดล จึงคำนวณจุดเตาใหม่เฉพาะตอนเปลี่ยน */
  function ensureFire(snap, site) {
    const mesh = st.meshes.get(site.id), old = st.fires.get(site.id);
    const key = `${site.tile}|${mesh?.userData.key ?? 'base'}`;
    if (old?.key === key) return;
    old?.fire.dispose();
    const p = fireSpot(site, st.models)?.applyMatrix4(mesh.matrixWorld) ?? sitePose(snap, site);
    const fire = isFire(site) ? createCampfire(view, p) : createCampfire(view, p, { base: false });
    fire.prewarm(st.look);
    st.fires.set(site.id, { key, fire });
  }

  /** แคมป์ค้างคืน (snap.camps) : กองไฟอัตโนมัติ + เสื่อ/เพิง · สร้างเมื่อโผล่ ลบเมื่อหาย · เสื่อรอโมเดลโหลดก่อน */
  function syncCamps(snap) {
    const live = new Set();
    for (const c of snap.camps || []) {
      live.add(c.id);
      let rec = st.camps.get(c.id);
      if (!rec) {
        const tile = snap.map.tiles[c.tile], [x, z] = campGap(snap, tile, view.treeAt), y = groundOn(snap, tile, x, z).y;
        const fire = createCampfire(view, { x, y, z });
        fire.prewarm(st.look);
        rec = { fire, mats: null, tile: c.tile, at: fire.spot, yaw: tileHash(c.tile, 11) * Math.PI * 2 };
        st.camps.set(c.id, rec);
      }
      if (!rec.mats && st.models) placeCampMats(rec);
    }
    for (const [id, rec] of st.camps) if (!live.has(id)) {
      rec.fire.dispose();
      if (rec.mats) { view.scene.remove(rec.mats); rec.mats.geometry.dispose(); }
      st.camps.delete(id);
    }
  }

  function placeCampMats(rec) {
    const geo = campGeometry(st.models);
    if (!geo) return;
    rec.mats = new Mesh(geo, view.propMat);
    rec.mats.position.set(rec.at.x, rec.at.y, rec.at.z);
    rec.mats.rotation.y = rec.yaw;
    rec.mats.castShadow = rec.mats.receiveShadow = true;
    view.scene.add(rec.mats);
  }

  /** คนที่หลับอยู่ที่ช่องแคมป์ = นอนในเต็นท์ (rig3d env.inTent : ไม่วาดตัวคน) */
  function inTent(a) { return a.pose === POSE.sleep && [...st.camps.values()].some((c) => c.tile === a.at); }
  /** ที่นอนของคนไม่มีเตียงที่หลับบนช่องกองไฟ (rig3d env.sleepSpot) : วงรอบไฟ ลำดับตามคนที่หลับอยู่ช่องเดียวกัน · ช่องอื่น = null (นอนตรงที่ยืน) */
  function sleepSpot(snap, a) {
    if (st.sleepTick !== snap.tick) {
      st.sleepTick = snap.tick; st.sleepers = new Map();
      for (const p of snap.people) if (p.pose === POSE.sleep && !p.inside) st.sleepers.set(p.at, [...(st.sleepers.get(p.at) || []), p.id]);
    }
    const i = (st.sleepers.get(a.at) || []).indexOf(a.id), site = snap.sites.find((s) => s.tile === a.at && isVillageFire(s)), fire = site && st.fires.get(site.id);
    return i >= 0 && fire ? bedSpot(fire.fire.spot, i, !isFire(site) ? BEDS.front : BEDS.n) : null;
  }

  /** กอข้าวของนาที่หว่านแล้ว + น้ำ แปลงกล้า ฟ่อนข้าวของนาดำ : สร้างครั้งเดียวต่อ site · ไม่มี sow และไม่ใช่นาดำที่เสร็จแล้ว (ยังว่าง/ไม่ใช่นา) = ลบ */
  function syncSow(snap, site) {
    let f = st.sows.get(site.id);
    if (!site.sow && !site.paddy && !site.plot && !site.orchard) { if (f) { f.dispose(); st.sows.delete(site.id); } return; }
    if (!f) { f = (site.orchard ? createOrchard : site.plot ? createPlot : createSowField)(view.scene); st.sows.set(site.id, f); }
    const p = sitePose(snap, site);
    if (site.plot || site.orchard) return f.update(p, site, st.models, groundRel(snap, p));
    f.update(p, site.sow, site.crop, site.id, groundRel(snap, p), site.field, site.paddy);
  }

  /** ที่ยืนของชาวไร่ที่ทำงานในนา (rig3d env.fieldSpot) : นาบนช่อง tile ที่วาดอยู่ → workSpot(task) · ไม่มี = null */
  function fieldSpot(snap, tile, task, id) {
    const rail = tile === snap.suburb?.slump && street?.slumps.find((s) => s.rail);   // รื้อราวเหล็ก = ยืนริมราว
    if (rail) return railStand(rail, snap.people.filter((p) => p.at === tile).findIndex((p) => p.id === id));
    if (task.startsWith(GARDEN_TASK)) return gardenSpot(snap, tile);
    const site = snap.sites.find((s) => s.tile === tile && (s.type === 'farm' || s.orchard)), f = site && st.sows.get(site.id);
    return f ? f.workSpot(task) : null;
  }

  /** ที่ยืนของคนดูแลแปลงผักข้างบ้าน (งาน garden_*) : บ้านบนช่อง tile ที่มีแปลง → ขอบหน้าแปลง · ไม่มี = null */
  function gardenSpot(snap, tile) {
    const site = snap.sites.find((s) => s.tile === tile && s.garden);
    if (!site) return null;
    const p = sitePose(snap, site), g = gardenStand(slotProbe(snap, p));
    return { x: p.x + g.x, z: p.z + g.z, face: g.face };
  }

  /** ป้ายแร่ : ป้ายประเมินที่ตีนผา (snap.signs) กับป้ายของสายที่เจอแล้วบนเขา (snap.ore · ชนิดเดียว) · สร้างครั้งเดียวต่อกุญแจ ป้ายที่ไม่อยู่แล้ว (สายหมด) ถูกถอน */
  function syncSigns(snap) {
    const want = [...(snap.signs || []).map((sg) => ['s' + sg.tile, sg.tile, sg.res]), ...(snap.ore || []).filter((v) => v.left > 0).map((v) => ['v' + v.tile, v.tile, [v.res]])];
    const live = new Set(want.map(([key]) => key));
    for (const [key, mesh] of st.signs) if (!live.has(key)) { view.scene.remove(mesh); mesh.geometry.dispose(); st.signs.delete(key); }
    for (const [key, tile, res] of want) {
      if (st.signs.has(key)) continue;
      const [cx, cz] = tileCenter(snap.map.tiles[tile]), x = cx + SIGN.at[0], z = cz + SIGN.at[1], mesh = new Mesh(signGeometry(res), view.propMat);
      mesh.position.set(x, groundAt(snap, x, z).y, z);
      mesh.castShadow = true;
      view.scene.add(mesh);
      st.signs.set(key, mesh);
    }
  }

  function syncSites(snap) {
    syncSigns(snap);
    const live = new Map();
    for (const site of snap.sites) {
      if (isFire(site) || site.type === SUBURB.kinds.rail.type) dropMesh(site.id); else putMesh(snap, site);
      if (isVillageFire(site)) ensureFire(snap, site);
      syncSow(snap, site);
      syncPile(snap, site);
      live.set(site.id, site);
    }
    for (const [id, f] of st.sows) if (!live.has(id)) { f.dispose(); st.sows.delete(id); }
    for (const id of [...st.meshes.keys()]) if (!live.has(id)) dropMesh(id);
    for (const id of [...st.piles.keys()]) if (!live.has(id)) dropPile(id);
    for (const [id, f] of st.fires) {
      const site = live.get(id);
      if (!site || !isVillageFire(site)) { f.fire.dispose(); st.fires.delete(id); continue; }
      const on = !!site.lit;
      f.on = on;
      for (const o of f.fire.parts) o.visible = on || o === f.fire.base;
    }
  }

  // ---------- กล้อง / คลิก ----------
  function focusTile(idx) {
    const t = st.snap && st.snap.map.tiles[idx];
    if (st.snap?.pickingCamp) return flyToTile(idx);
    if (t) view.rig.focus(...tileCenter(t));
  }

  function flyToTile(idx, near = CAM.zoomDefault) {
    const t = st.snap?.map.tiles[idx];
    if (t) view.rig.flyTo(...tileCenter(t), zoom ?? near);
  }

  /** ช่องที่ชี้ : ยิงรังสีใส่พื้น + อาคาร (ข้ามต้นไม้/หินที่เป็น instance) · เจออาคารใช้ช่องของ site นั้นเลย */
  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1)), view.rig.camera);
    const targets = view.terrainChunks.filter((m) => m.visible && raycaster.ray.intersectsBox(m.geometry.boundingBox));
    for (const m of st.meshes.values()) if (m.visible) targets.push(m);
    if (street?.sign) targets.push(street.sign);
    if (street) targets.push(...street.slides);
    const hit = raycaster.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const map = st.snap.map, own = hit.object.userData.tile;
    return own !== undefined ? map.tiles[own] : tileAtPoint(map, hit.point.x / S3, hit.point.z / S3);
  }

  function click(e) {
    const tile = st.clickCb && st.snap && pickAt(e.clientX, e.clientY);
    if (!tile || st.snap.vis[tile.idx] !== 1) return;
    st.clickCb({ x: tile.x, y: tile.y, idx: tile.idx, type: tile.type, h: tile.h, biome: tile.biome, person: null });
  }

  /** แยกคลิกออกจากการลากกล้อง : ปล่อยปุ่มใกล้จุดกดมากพอ = คลิก */
  let down = null;
  /** นิ้วสั่นกว่าเมาส์ จึงยอมให้ขยับได้มากกว่า · นิ้วที่สองลงจอ = บีบซูม ไม่ใช่แตะ */
  canvas.addEventListener('pointerdown', (e) => { down = e.button === PRIMARY && e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < (e.pointerType === 'touch' ? VIEW.touchDragPx : VIEW.dragPx)) click(e);
    down = null;
  });

  // ---------- โหมดวางอาคาร (R3) ----------
  /** o = ข้อมูลชุดเดียวกับ 2D { building, mask, sel } (null = ปิดโหมด) · mask/sig = ชุดที่วาดเส้นอยู่ · hover = ช่องใต้เมาส์ (-1 = ไม่มี) */
  const place = { o: null, mask: null, sig: '', lines: null, ghost: null, ghostKey: '', hover: -1, pointer: null };
  const rgb = (hex) => new Color(hex).toArray();
  const lineRgb = { ok: rgb(PLACE.ok), no: rgb(PLACE.no), cur: rgb(PLACE.cur), zone: rgb(PLACE.zone), zoneCan: rgb(PLACE.zoneCan) };
  const zones = { sig: '', lines: null, site: null };
  const lineMat = new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const ghostMat = (hex) => new MeshBasicMaterial({ vertexColors: true, color: hex, transparent: true, opacity: PLACE.ghostOpacity, depthWrite: false });
  const ghostMats = { ok: ghostMat(PLACE.ghostOk), no: ghostMat(PLACE.ghostNo) };

  const sameMask = (a, b) => (!a || !b ? a === b : a.length === b.length && a.every((v, i) => v === b[i]));

  function dropPlaced(key) {
    const m = place[key];
    if (m) { view.scene.remove(m); m.geometry.dispose(); place[key] = null; }
  }

  /** มาสก์ของโหมดปัจจุบัน : โหมดวางอาคาร = o.mask · โหมดแก้เขตปลูก = o.zone.mask */
  const maskOf = (o) => (o ? (o.zone ? o.zone.mask : o.mask) : null);
  /** ลายเซ็นของชั้นเส้น : โหมดแก้เขตเปลี่ยนเมื่อร่างเปลี่ยน */
  const gridSig = (o, snap) => (!o ? '' : o.zone ? `zone|${o.zone.site}|${[...o.zone.draft].join(',')}|${snap.rev.vis}` : `${o.building}|${o.sel}|${snap.rev.vis}`);
  /** สีเส้นต่อช่อง : แก้เขต = ร่างเขียวสด · ช่องที่รับได้เขียวหม่นกลืนหญ้า (zoneCan) · อื่น ๆ ไม่วาด · วางอาคาร = เขียว/แดง/ทอง */
  const gridColor = (o, snap) => {
    if (o.zone) { const d = new Set(o.zone.draft); return (t) => (snap.vis[t.idx] !== SEEN ? null : d.has(t.idx) ? lineRgb.zone : o.zone.mask[t.idx] ? lineRgb.zoneCan : null); }
    return (t) => (snap.vis[t.idx] !== SEEN ? null : t.idx === o.sel ? lineRgb.cur : o.mask[t.idx] ? lineRgb.ok : snap.pickingCamp ? null : lineRgb.no);
  };

  /** เส้นขอบทุกช่องที่มองเห็น : geometry เดียว สร้างใหม่เฉพาะเมื่อมาสก์ ช่องที่เลือก (หรือร่างเขต) หรือหมอกเปลี่ยน */
  function syncPlaceGrid(snap) {
    const o = place.o, sig = gridSig(o, snap);
    if (sig === place.sig && sameMask(maskOf(o), place.mask)) return;
    place.sig = sig;
    place.mask = o ? maskOf(o).slice() : null;
    dropPlaced('lines');
    if (!o) return;
    place.lines = new LineSegments(buildGridGeometry(snap.map, snap.vis, { colorOf: gridColor(o, snap), inset: o.zone ? PLACE.zoneInset : PLACE.inset, lift: PLACE.lift }), lineMat);
    place.lines.frustumCulled = false;
    view.scene.add(place.lines);
  }

  /** เงาอาคาร : ช่องใต้เมาส์ก่อน ไม่มีใช้ช่องที่แตะเลือกไว้ (มือถือ) · เขียว = วางได้ แดง = ไม่ได้ */
  function syncGhost(snap) {
    const o = place.o && !place.o.zone ? place.o : null, idx = o ? (place.hover >= 0 ? place.hover : o.sel) : -1;
    const key = idx >= 0 && snap.vis[idx] === SEEN ? `${o.building}|${idx}|${o.mask[idx]}|${st.models ? 1 : 0}` : '';
    if (key === place.ghostKey) return;
    place.ghostKey = key;
    dropPlaced('ghost');
    if (!key) return;
    const fake = { id: 0, type: o.building, tile: idx, stage: 'done', progress: 1, damaged: false }, p = sitePose(snap, fake);
    const mesh = new Mesh(siteGeometry(fake, st.models, groundRel(snap, p)), o.mask[idx] ? ghostMats.ok : ghostMats.no);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = p.yaw;
    mesh.renderOrder = 2;
    view.scene.add(mesh);
    place.ghost = mesh;
  }

  /** ช่องใต้เมาส์ : ยิงรังสีครั้งเดียวต่อเฟรมเมื่อเมาส์ขยับระหว่างโหมดวาง */
  function updateHover(snap) {
    const p = place.pointer;
    if (!p) return;
    place.pointer = null;
    const tile = place.o && pickAt(p.x, p.y);
    place.hover = tile && snap.vis[tile.idx] === SEEN ? tile.idx : -1;
  }

  function setPlaceOverlay(o = {}) {
    place.o = o && (o.zone || (o.mask && o.building)) ? o : null;   // { building, mask, sel } วางอาคาร · { zone: { mask, draft, site } } แก้เขตปลูก
    if (!place.o) place.hover = -1;
  }

  canvas.addEventListener('pointermove', (e) => { if (place.o && e.pointerType === 'mouse') place.pointer = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerleave', () => { place.pointer = null; place.hover = -1; });

  /** เขตทำงาน (snap.zones) ของอาคารที่เปิดการ์ดอยู่ (setZoneSite) : ขอบหกเหลี่ยมสีเขียวด้านในช่อง · ไม่มีการ์ดเปิด = ซ่อน · ระหว่างโหมดแก้เขตใช้ชั้นไฮไลต์ของโหมดแทน */
  function syncZones(snap) {
    const z = place.o && place.o.zone ? null : (snap.zones || []).find((x) => x.site === zones.site), list = z ? z.tiles : [], sig = list.length ? list.join(',') + '|' + snap.rev.vis : '';
    if (sig === zones.sig) return;
    zones.sig = sig;
    if (zones.lines) { view.scene.remove(zones.lines); zones.lines.geometry.dispose(); zones.lines = null; }
    if (!sig) return;
    const set = new Set(list), colorOf = (t) => (set.has(t.idx) && snap.vis[t.idx] === SEEN ? lineRgb.zone : null);
    zones.lines = new LineSegments(buildGridGeometry(snap.map, snap.vis, { colorOf, inset: PLACE.zoneInset, lift: PLACE.lift }), lineMat);
    zones.lines.frustumCulled = false;
    view.scene.add(zones.lines);
  }

  /** ทางเดิน : สร้างใหม่เมื่อความสึก (วันละครั้ง) หรือหมอกเปลี่ยน */
  const paths = { sig: '', mesh: null, mat: new MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, metalness: 0, side: DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) };
  function syncPaths(snap) {
    const sig = snap.rev.wear + '|' + snap.rev.vis;
    if (sig === paths.sig) return;
    paths.sig = sig;
    if (paths.mesh) { view.scene.remove(paths.mesh); paths.mesh.geometry.dispose(); paths.mesh = null; }
    const geo = pathGeometry(snap, groundOn, tileCenter);
    if (!geo) return;
    paths.mesh = new Mesh(geo, paths.mat);
    paths.mesh.frustumCulled = false;
    view.scene.add(paths.mesh);
  }

  /** ไฟริมทาง : เลือกจุดใหม่เมื่อความสึก (วันละครั้ง) หมอก หรือจำนวนอาคารเปลี่ยน · เสาอยู่ตลอด เปลวกับวงแสงพื้นมีเฉพาะช่วงมืด */
  const lamps = { sig: '', spots: [], posts: null, pool: null, mat: new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }) };
  function syncLamps(snap) {
    const sig = snap.rev.wear + '|' + snap.rev.vis + '|' + snap.sites.length;
    if (sig === lamps.sig) return;
    lamps.sig = sig;
    for (const m of [lamps.posts, lamps.pool]) if (m) { view.scene.remove(m); m.geometry.dispose(); }
    lamps.spots = lampSpots(snap);
    lamps.posts = lamps.pool = null;
    if (!lamps.spots.length) return;
    lamps.posts = new Mesh(lampGeometry(lamps.spots), view.propMat);
    lamps.pool = new Mesh(poolGeometry(lamps.spots), lamps.mat);
    lamps.posts.castShadow = true;
    lamps.posts.frustumCulled = lamps.pool.frustumCulled = false;
    view.scene.add(lamps.posts, lamps.pool);
  }
  /** เปลวของอาคาร (จุดจาก siteFlames) : ไฟส่องสว่างติดตอนมืด · ไฟงานติดเมื่อมีคนทำงานอยู่ที่ช่อง */
  function lightSites(snap, dark) {
    const busy = new Set(snap.people.filter((p) => p.pose.startsWith(POSE.workPrefix)).map((p) => p.at));
    for (const [id, m] of st.meshes) {
      const on = (f) => (f.when === FLAME_WHEN.night ? dark : busy.has(m.userData.tile));
      m.userData.flames.forEach((f, i) => { if (on(f)) flames.put('site' + id + '_' + i, f.at.x, f.at.y, f.at.z, f.size); });
    }
  }
  /** ?win=warm หรือต้นแบบ 5 วัน (snap.proto) · หน้าต่างค่อย ๆ สว่างตามแสงกองไฟช่วงพลบค่ำ */
  const paneMat = () => new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const windows = { sig: '', mesh: null, mat: q.get(WINDOW.param) === WINDOW.warm ? paneMat() : null };
  function syncWindows(snap, dark) {
    if (snap.proto) windows.mat ??= paneMat();
    if (!windows.mat) return;
    const fire = st.look?.fire ?? (dark ? 1 : 0);
    windows.mat.opacity = WINDOW.opacity * Math.max(0, (fire - WINDOW.fadeFrom) / (1 - WINDOW.fadeFrom));
    const on = windows.mat.opacity > 0, anyHoused = on && snap.sites.some((s) => s.occupied);
    const lit = on ? snap.sites.filter((s) => s.occupied || !anyHoused)
      .map((s) => st.meshes.get(s.id)).filter((m) => m?.userData.windows) : [];
    // putMesh เปลี่ยน mesh เมื่อ siteKey เปลี่ยน รวมถึงตอนโหลดโมเดลเสร็จ
    const sig = lit.map((m) => m.id).join(',');
    if (sig === windows.sig) return;
    windows.sig = sig;
    if (windows.mesh) { view.scene.remove(windows.mesh); windows.mesh.geometry.dispose(); windows.mesh = null; }
    if (!lit.length) return;
    windows.mesh = new Mesh(paneGeometry(lit.map((m) => m.userData.windows)), windows.mat);
    view.scene.add(windows.mesh);
  }
  function lightLamps(snap) {
    const lit = !!snap.clock.dark;
    lightSites(snap, lit);
    syncWindows(snap, lit);
    if (lamps.pool) lamps.pool.visible = lit;
    if (lit) for (const s of lamps.spots) flames.put('lamp' + s.t.idx, s.x, s.y + LAMP.post[1] + LAMP.cup[1], s.z, LAMP.flame);
  }

  /** หมอกเช้า : สร้างใหม่เมื่อหมอกสงครามเปลี่ยน (ตำแหน่งแผ่นหมอกขึ้นกับช่องที่เห็น) · ความทึบและสีตามเวลา */
  function syncMist(snap, dt, minute) {
    if (st.mistVis !== snap.rev.vis) {
      if (st.mist) st.mist.dispose();
      st.mist = createMist(view.scene, snap, (x, z) => groundAt(snap, x, z).y);
      st.mistVis = snap.rev.vis;
    }
    st.mist.update(dt, st.time, minute);
  }

  const SIGN_TURN = 0.45;   // ป้ายทางเอียงตามถนนได้แค่นี้ (เรเดียน) : ต้องอ่านลูกศรออกจากมุมกล้องเสมอ
  const RAIL = SUBURB.kinds.rail.type, isRailLeft = (s) => s.type === RAIL && !s.searched;   // ราวเหล็กวาดกับถนน ไม่ใช่โมเดลอาคาร
  let street = null;
  function syncStreet(snap) {
    const sub = snap.suburb;
    const key = sub && [snap.rev.vis, snap.rev.nature, snap.sites.length, sub.road, sub.street, sub.lead, snap.sites.some(isRailLeft), !!st.models].join('|');
    if (street && street.key === key && street.map === snap.map) return;
    for (const mesh of street?.meshes || []) { view.scene.remove(mesh); mesh.geometry.dispose(); }
    street = null;
    if (!sub) return;
    const occupied = new Set(snap.sites.filter(s => s.type !== RAIL).map(s => s.tile));
    const visible = i => snap.vis[i] === 1 && !occupied.has(i);
    const lead = sub.lead != null && visible(sub.lead) ? sub.lead : null;
    const height = (t,x,z) => groundOn(snap,t,x,z).y;
    const slumps = roadSlumps([...sub.road, ...sub.street].map(i => snap.map.tiles[i]), visible, tileCenter, height, sub.slump);   // คนเดินบนทางลาดดินถล่ม
    street = { key, map: snap.map, meshes: [], slumps, slides: [], spots: lead == null ? [] : [{ tile: lead }] };
    const { geo, edges } = suburbPaving(snap, visible, (x,z) => slumpAt(slumps,x,z));
    function put(g, shadow) {
      const mesh = new Mesh(g, view.propMat);
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      view.scene.add(mesh);
      street.meshes.push(mesh);
      return mesh;
    }
    if (geo.attributes.position.count) put(geo, false);
    const stripped = snap.sites.some(s => s.type === RAIL && s.searched);
    for (const s of slumps) { const m = put(slumpGeometry(s, (x,z) => groundAt(snap,x,z).y, stripped), true); if (s.rail) { m.userData.tile = sub.slump; street.slides.push(m); } }
    if (!st.models) return;
    if (edges.length) put(streetFurniture(edges, st.models, tileCenter, height), true);
    if (lead == null) return;
    const t = snap.map.tiles[lead], [x,z] = tileCenter(t);
    street.sign = put(streetSign(st.models), true);
    street.sign.position.set(x, height(t,x,z), z);
    // ลูกศรบนป้ายชี้ไปช่องถัดไปของถนน พลิกด้านแทนการหมุนเกินครึ่งรอบ
    const route = [...sub.road, ...sub.street], next = snap.map.tiles[route[route.indexOf(lead) + 1]];
    if (next) {
      const side = next.px < t.px ? -1 : 1;
      street.sign.scale.x = side;
      street.sign.rotation.y = Math.max(-SIGN_TURN, Math.min(SIGN_TURN, Math.atan2((t.py - next.py) * side, Math.abs(next.px - t.px))));
    }
    street.sign.userData.tile = lead;
  }

  const beacons = createBeacons(view.scene);
  function syncPlace(snap) {
    if (snap.suburb || street) syncStreet(snap);
    beacons.update(snap, view.rig.state.zoom, st.time, street?.spots, view.rig.state.pov);
    syncPaths(snap);
    syncLamps(snap);
    syncZones(snap);
    updateHover(snap);
    syncPlaceGrid(snap);
    syncGhost(snap);
  }

  // ---------- วนวาด ----------
  /** เริ่มครั้งแรก : ตั้งขนาด + โฟกัสที่จุดเริ่ม (map.start เหมือน 2D) */
  function firstFrame(snap) {
    view.resize();
    if (st.ready) {
      syncSites({ sites: [] });
      syncOres({});
      syncCamps({});
      st.sleepTick = -1;
    }
    zones.sig = paths.sig = lamps.sig = null;
    st.ready = true;
    if (view.rig.state.overview || view.rig.state.personId != null) return;
    const [fx, fy] = (new URLSearchParams(location.search).get(VIEW.focusParam) || '').split(',').map(Number), at = Number.isFinite(fy) ? { x: fx, y: fy } : snap.map.start;   // ?focus=x,y ใช้ถ่ายภาพ
    const start = snap.map.tiles.find((t) => t.x === at.x && t.y === at.y);
    if (start) view.rig.focus(...tileCenter(start));
  }

  function render(snap, alpha = 0) {
    const now = performance.now(), dt = Math.min(VIEW.maxDt, (now - st.last) / 1000 || 0);
    st.last = now;
    // ใช้ snapshot ฝั่งภาพชุดเดียวกันตั้งแต่คลิก วางอาคาร ไปจนถึงอากาศ
    const changed = st.snap?.map !== snap.map, picking = !!snap.pickingCamp;
    if (changed || picking !== !!st.snap?.pickingCamp) {
      place.sig = place.ghostKey = null;
      place.hover = -1;
      st.mistVis = -1;
    }
    st.snap = view.setSnapshot(snap);
    if (!st.ready || changed) firstFrame(st.snap);
    updateScene(st.snap, alpha, dt);
    // rig.update อ่านเป้าของเฟรมนี้ก่อนคำนวณมุมมอง ฝน และช่องใต้เมาส์
    view.render(dt, () => {
      weather.update(st.snap, alpha, dt);
      syncPlace(st.snap);
      lightLamps(st.snap);
      flames.update(dt, st.look);
    });
  }

  function updateScene(snap, alpha, dt) {
    const minute = snap.pickingCamp ? DAY_MIN / 2 : (snap.clock.minute + alpha * GAME_META.minutesPerTick) % DAY_MIN;
    st.look = view.setMinute(minute);
    syncSites(snap);
    syncOres(snap);
    syncCamps(snap);
    for (const f of st.fires.values()) if (f.on) f.fire.update(dt, st.look);
    for (const c of st.camps.values()) c.fire.update(dt, st.look);
    st.time += dt;
    tickFields(st.time);
    syncMist(snap, dt, minute);
    poses.clear();
    if (st.actors) st.actors.update(snap, alpha, st.time, st.look);
    syncPioneer(snap, alpha);
  }

  /** ยืนซ้อนอยู่กลางตัวอาคาร (เช้าก่อนออกจากบ้าน) : กล้องต้องถอยออกมานอกผนัง */
  const indoors = (snap, at, [x, z]) => snap.sites.some((s) => s.tile === at && !PATH_B.walk.pass.includes(s.type) && Math.hypot(...tileCenter(snap.map.tiles[at]).map((v, i) => v - [x, z][i])) < PATH_B.walk.solid);

  function syncPioneer(snap, alpha) {
    const me = snap.pioneer, id = view.rig.state.personId;
    if (!me && id == null && !st.rings) return;
    const home = me?.homeId == null ? null : snap.sites.find((s) => s.id === me.homeId);
    const center = (idx) => idx != null && snap.map.tiles[idx] ? tileCenter(snap.map.tiles[idx]) : null;
    const position = (p) => {
      if (!p) return null;
      if (p.inside) return center(p.id === me?.id && home ? home.tile : p.at);
      const pos = poses.get(p.id);
      if (pos) return [pos.x, pos.z];
      const a = center(p.at), b = center(p.to) || a; // ระหว่างโหลดโมเดล
      return a && a.map((v, i) => lerp(v, b[i], p.t ?? alpha));
    };
    const person = me?.id == null ? null : snap.people.find((p) => p.id === me.id);
    const at = position(person);
    view.rig.state.steering = !!me?.manual;
    if (id != null) {
      const who = id === me?.id ? person : snap.people.find((p) => p.id === id), target = position(who);
      if (target) view.rig.follow(...target, who.inside || indoors(snap, who.at, target)); else view.rig.followPerson(null);
    }
    if (!me && !st.rings) return;
    const rings = (st.rings ??= createPioneerRings(view.scene));
    rings.person.material.opacity = 0.78 + 0.16 * Math.sin(st.time * PIONEER.pulse);
    const placeRing = (mesh, point, radius) => {
      mesh.visible = !!point;
      if (!point) return;
      const [x, z] = point;
      mesh.position.set(x, actorEnv.ground(snap, x, z) + PIONEER.lift, z);
      mesh.scale.setScalar(radius);
    };
    placeRing(rings.person, view.rig.state.pov ? null : at, person?.inside ? 0.86 : 0.34);
    placeRing(rings.home, center(home?.tile), 0.7);
    placeRing(rings.order, center(me?.orderTile), 0.95);
  }

  return {
    followPerson: view.rig.followPerson, onFollowChange: view.rig.onFollowChange, setPov: view.rig.setPov, onPovChange: view.rig.onPovChange, setPovShift: view.rig.setPovShift,
    setStick: view.rig.setStick, walkInput: view.rig.walkInput, pioneerAt: () => poses.get(st.snap?.pioneer?.id) ?? null,
    setOverview: (on) => view.rig.setOverview(on), flyToTile,
    render, resize: () => view.resize(), focusTile, stats: () => ({ ...view.stats(), actors: st.actors ? st.actors.count() : 0 }),
    onTileClick(cb) { st.clickCb = cb; },
    setPlaceOverlay,
    /** อาคารที่เปิดการ์ดอยู่ (null = ไม่มี) : วาดเส้นเขตทำงานเฉพาะของอาคารนี้ */
    setZoneSite(id) { zones.site = id ?? null; },
  };
}

function createPioneerRings(scene) {
  const ring = (color, inner, sides) => {
    const mat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
    const mesh = new Mesh(new RingGeometry(inner, 1, sides).rotateX(-Math.PI / 2), mat);
    scene.add(mesh);
    return mesh;
  };
  return { person: ring(PIONEER.person, 0.83, 24), home: ring(PIONEER.home, 0.86, 6), order: ring(PIONEER.order, 0.92, 32) };
}

/** เสาแสงปลายจางและวงแหวนที่ฐาน ใช้ geometry ร่วมกันทุกทำเล */
function createBeacons(scene) {
  const { color, height, radius, pulse, scaleMax } = BEACON;
  const beam = new CylinderGeometry(0.16, radius * 0.7, height, 12, 1, true).translate(0, height / 2, 0);
  const position = beam.attributes.position, colors = [];
  for (let i = 0; i < position.count; i++) colors.push(1, 1, 1, 1 - position.getY(i) / height);
  beam.setAttribute('color', new Float32BufferAttribute(colors, 4));
  const ring = new RingGeometry(radius * 0.7, radius, 24).rotateX(-Math.PI / 2);
  const base = { color, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide };
  const glow = new MeshBasicMaterial({ ...base, blending: AdditiveBlending, vertexColors: true });
  const rim = new MeshBasicMaterial({ ...base, opacity: 0.96 });
  const markers = new Map();
  function update(snap, zoom, time, lead, pov) {
    glow.visible = !pov;   // มุมมองตัวละคร : ลำแสงบังหน้า เหลือแค่วงที่พื้น
    const spots = snap.pickingCamp ? snap.campSpots ?? [] : lead ?? [];
    for (const [id, m] of markers) {
      if (spots.some((s) => s.tile === id)) continue;
      scene.remove(m);
      markers.delete(id);
    }
    const sign = !!lead?.length, wave = Math.sin(time * pulse);
    glow.depthTest = rim.depthTest = sign;
    glow.opacity = sign ? .105 + .065 * wave : .52 + .14 * wave;
    rim.opacity = sign ? .73 + .2 * wave : .96;
    for (const { tile } of spots) {
      let m = markers.get(tile);
      if (!m) {
        m = new Mesh(ring, rim);
        const shaft = new Mesh(beam, glow);
        m.renderOrder = 8; shaft.renderOrder = 7;
        m.add(shaft); scene.add(m); markers.set(tile, m);
      }
      const t = snap.map.tiles[tile], [x, z] = tileCenter(t);
      m.position.set(x, groundOn(snap, t, x, z).y + PLACE.lift, z);
      m.scale.setScalar(Math.min(scaleMax, Math.max(1, 0.5 / zoom)) * (sign ? .92 + .07 * wave : 1));
    }
  }
  return { update };
}

// ====================== ที่นอนกลางแจ้ง · ไฟริมทาง ======================
/** ที่นอนลำดับ i รอบจุดไฟ c { x, z } (วงละ perRow คน) : คืน { x, z, face } (โลก · x, z = ตำแหน่งเท้า · face = ทิศที่หันหน้า ตรงข้ามทิศหัว) */
function bedSpot(c, i, perRow) {
  const a = ((i % perRow) / BEDS.n) * Math.PI * 2, r = (BEDS.ring + Math.floor(i / perRow) * BEDS.row) * MODEL_SCALE;
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, face: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}

/** จุดตั้งเสาคบริมทาง [{ t, x, y, z }] (กติกาอยู่ที่ LAMP) */
function lampSpots(snap) {
  const map = snap.map, tileOf = (s) => map.tiles[s.tile], fires = snap.sites.filter(isVillageFire).map(tileOf), busy = new Set(snap.sites.map((s) => s.tile)), out = [];
  const town = [...fires, ...snap.sites.filter((s) => s.stage === 'done' && BUILDINGS[s.type].beds).map(tileOf)], inTown = (t) => town.some((h) => hexDist(h, t) <= LAMP.town);
  const worn = wornPlazas(snap, LAMP.from).filter(({ t }) => !busy.has(t.idx) && t.type !== TILE_TYPE.stream && inTown(t)).sort((a, b) => b.k - a.k || a.t.idx - b.t.idx);
  for (const { t } of worn) {
    if (out.length >= LAMP.max) break;
    if (fires.some((f) => hexDist(f, t) < LAMP.fireGap) || out.some((o) => hexDist(o.t, t) < LAMP.gap)) continue;
    const a = tileHash(t.idx, LAMP.salt) * Math.PI * 2, [cx, cz] = tileCenter(t), x = cx + Math.cos(a) * LAMP.off, z = cz + Math.sin(a) * LAMP.off;
    out.push({ t, x, z, y: groundOn(snap, t, x, z).y });
  }
  return out;
}

function colorGeo(pos, col) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** เสาคบทุกต้นเป็น geometry เดียว : เสาไม้ + ถ้วยไฟ */
function lampGeometry(spots) {
  const pos = [], col = [], box = boxer(pos, col), [w, h] = LAMP.post, [cw, ch] = LAMP.cup;
  for (const { x, y, z } of spots) { box(LAMP.wood, x - w, y, z - w, x + w, y + h, z + w); box(LAMP.iron, x - cw, y + h, z - cw, x + cw, y + h + ch, z + cw); }
  return colorGeo(pos, col);
}

/** บานหน้าต่างของบ้านที่มีไฟ รวมเป็นก้อนเดียว · ไล่สีตามความสูงในสามเหลี่ยมเดียวกัน (กระจกทุกบานเป็นสี่เหลี่ยมตั้ง สามเหลี่ยมจึงสูงเต็มบาน) */
function paneGeometry(panes) {
  const pos = panes.flatMap((p) => [...p]), col = [], g = new BufferGeometry(), low = new Color(WINDOW.low).toArray(), high = new Color(WINDOW.high).toArray();
  for (let i = 0; i < pos.length; i += 9) {
    const ys = [pos[i + 1], pos[i + 4], pos[i + 7]], mid = (Math.min(...ys) + Math.max(...ys)) / 2;
    for (const y of ys) col.push(...(y < mid ? low : high));
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  return g;
}

/** วงแสงบนพื้นของเสาคบทุกต้น (ผสมแบบบวก) : สว่างที่โคนเสา จางเป็น 0 ที่ขอบ */
function poolGeometry(spots) {
  const pos = [], col = [], [r, al, n] = LAMP.pool, c = new Color(LAMP.glow).multiplyScalar(al).toArray(), rim = (a) => [Math.sin(a) * r, Math.cos(a) * r];
  for (const { x, y, z } of spots) {
    for (let i = 0; i < n; i++) {
      const [x0, z0] = rim((i / n) * Math.PI * 2), [x1, z1] = rim(((i + 1) / n) * Math.PI * 2), yy = y + LAMP.lift;
      pos.push(x, yy, z, x + x0, yy, z + z0, x + x1, yy, z + z1);
      col.push(...c, 0, 0, 0, 0, 0, 0);
    }
  }
  return colorGeo(pos, col);
}

// ====================== แคมป์ในป่า ======================
/** ที่ว่างระหว่างต้นไม้ในช่อง : จุดลองกลางช่องและวงรอบ (rings × dirs) เลือกจุดที่ห่างโคนต้นที่สุด (ต้นยืน ตอ ต้นล้ม) · ต้นใหญ่ (s มาก) กินที่มากกว่า */
const CAMP_GAP = Object.freeze({ rings: [0.3, 0.55], dirs: 8, trunk: 0.12 });
function campGap(snap, tile, treeAt) {
  const [cx, cz] = tileCenter(tile), f = (snap.forest || []).find((e) => e.tile === tile.idx);
  const n = snap.trees[tile.idx] + (f ? f.stumps + f.fallen : 0), trunks = [];
  for (let i = 0; i < n; i++) trunks.push(treeAt(tile.idx, i));
  const room = (x, z) => Math.min(Infinity, ...trunks.map((t) => Math.hypot(t.x - x, t.z - z) - t.s * CAMP_GAP.trunk));
  let best = [cx, cz], score = room(cx, cz);
  for (const r of CAMP_GAP.rings) {
    for (let k = 0; k < CAMP_GAP.dirs; k++) {
      const a = (k / CAMP_GAP.dirs) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, v = room(x, z);
      if (v > score + 1e-6) { best = [x, z]; score = v; }
    }
  }
  return best;
}

// ====================== เอฟเฟกต์ของงานป่า/น้ำ ======================
/** วงน้ำ ละอองน้ำ และเศษปลิว (เศษไม้ ดิน ใบ) · ไร้สถานะต่อเฟรม : รับเหตุการณ์ (เวลาเกิด ที่ ชนิด) แล้ววาดตามอายุ · ตัวสุ่มมาจากเวลาเกิด จึงทวนซ้ำได้ */
const WORK_FX = Object.freeze({
  ring: { pool: 14, life: 1.3, r0: 0.04, r1: 0.42, color: '#E6F2F4', opacity: 0.75, lift: 0.012, order: 3 },
  drop: { perSplash: 9, pool: 6, life: 0.55, speed: [0.5, 1.1], up: [0.9, 1.6], gravity: 5.5, size: 2, color: '#F2FAFC' },
  bits: { chip: { color: '#E0C08A', max: 48, life: 0.55, spread: 0.9 }, dirt: { color: '#6B5236', max: 48, life: 0.6, spread: 1.4 }, leaf: { color: '#6FA443', max: 64, life: 0.9, spread: 1.8 } },
  keep: 64, hidden: -1e4, gravity: 4.9, bitSize: 3, bitUp: [0.6, 1.4],
});

function dotCloud(scene, color, size, max) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(max * 3).fill(WORK_FX.hidden), 3));
  const pts = new Points(g, new PointsMaterial({ color, size, sizeAttenuation: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  return pts;
}

/** วงน้ำ : วงละหนึ่งเหตุการณ์ ขยายออกแล้วจาง */
function drawRings(rings, live, now) {
  const R = WORK_FX.ring;
  rings.forEach((m, i) => {
    const e = live[i];
    m.visible = !!e;
    if (!e) return;
    const a = (now - e.t) / R.life;
    m.position.set(e.x, e.y + R.lift, e.z);
    m.scale.setScalar(lerp(R.r0, R.r1 * e.size, 1 - (1 - a) ** 2));
    m.material.opacity = R.opacity * (1 - a);
  });
}

/** ละอองน้ำ : เหตุการณ์ splash ที่ยังอายุไม่เกิน drop.life · อนุภาคพุ่งขึ้นแล้วตกตามแรงโน้มถ่วง */
function drawDrops(points, live, now) {
  const D = WORK_FX.drop, arr = points.geometry.attributes.position;
  arr.array.fill(WORK_FX.hidden);
  live.filter((e) => e.kind === 'splash' && now - e.t < D.life).slice(0, D.pool).forEach((e, s) => {
    const rnd = mulberry32(Math.round(e.t * 1000) + s * 31), age = now - e.t;
    for (let k = 0; k < D.perSplash; k++) {
      const ang = rnd() * Math.PI * 2, sp = lerp(...D.speed, rnd()) * e.size * 0.5, up = lerp(...D.up, rnd()) * e.size * 0.5, y = e.y + up * age - 0.5 * D.gravity * age * age;
      if (y > e.y - 0.02) arr.setXYZ(s * D.perSplash + k, e.x + Math.cos(ang) * sp * age, y, e.z + Math.sin(ang) * sp * age);
    }
  });
  arr.needsUpdate = true;
}

/** เศษปลิวชนิดหนึ่ง : กลุ่มเหตุการณ์ { t, x, y, z, n } */
function drawBits(pts, spec, list, now) {
  const arr = pts.geometry.attributes.position;
  let k = 0;
  for (const b of list) {
    const age = now - b.t;
    if (age < 0 || age > spec.life) continue;
    const r = mulberry32(Math.round(b.t * 1000) + 7);
    for (let i = 0; i < b.n && k < spec.max; i++, k++) {
      const vx = (r() - 0.5) * spec.spread, vz = (r() - 0.5) * spec.spread, vy = lerp(...WORK_FX.bitUp, r());
      arr.setXYZ(k, b.x + vx * age, b.y + vy * age - WORK_FX.gravity * age * age, b.z + vz * age);
    }
  }
  for (; k < spec.max; k++) arr.setXYZ(k, 0, WORK_FX.hidden, 0);
  arr.needsUpdate = true;
}

/** createWorkFx(scene) → { ring, splash, bits, draw(now) } · ring/splash(x,y,z,size,now) · bits(kind,x,y,z,n,now) kind = chip | dirt | leaf · draw(now) เรียกทุกเฟรมครั้งเดียว */
export function createWorkFx(scene) {
  const R = WORK_FX.ring, D = WORK_FX.drop, events = [], bitList = { chip: [], dirt: [], leaf: [] };
  const rings = Array.from({ length: R.pool }, () => {
    const m = new Mesh(new RingGeometry(0.85, 1, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: R.color, transparent: true, depthWrite: false }));
    m.renderOrder = R.order;
    scene.add(m);
    return m;
  });
  const drops = dotCloud(scene, D.color, D.size, D.perSplash * D.pool);
  const clouds = Object.fromEntries(Object.entries(WORK_FX.bits).map(([k, s]) => [k, dotCloud(scene, s.color, WORK_FX.bitSize, s.max)]));
  const push = (list, e) => { list.push(e); if (list.length > WORK_FX.keep) list.shift(); };
  return {
    ring: (x, y, z, size, t) => push(events, { t, x, y, z, size, kind: 'ring' }),
    splash: (x, y, z, size, t) => push(events, { t, x, y, z, size, kind: 'splash' }),
    bits: (kind, x, y, z, n, t) => push(bitList[kind], { t, x, y, z, n }),
    draw(now) {
      const live = events.filter((e) => now >= e.t && now - e.t < R.life).sort((a, b) => b.t - a.t);
      drawRings(rings, live, now);
      drawDrops(drops, live, now);
      for (const [k, spec] of Object.entries(WORK_FX.bits)) drawBits(clouds[k], spec, bitList[k], now);
    },
  };
}
