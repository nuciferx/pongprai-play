// gardenPlace.js — ชั้นตรรกะล้วนของสวนผู้เล่น : ตรวจที่วางแปลง/ไม้ผล ท่อน้ำ ระยะโตของไม้ผล (DESIGN_garden.md) · ไม่รู้จัก DOM ไม่รู้จัก three
import { BED, GARDEN, LAND, PLACE } from './config.js';
import { isWet } from './plot.js';
import { YARD_BLOCKS } from './scenery.js';

const EPS = 1e-9;
const SAMPLES = 4;   // จุดตรวจเป็นตาราง (SAMPLES+1)² ทั่วกรอบ ใช้ตรวจเส้นทางและน้ำ
const quarter = (yaw) => Math.abs(Math.round((yaw ?? 0) / GARDEN.turn)) % 2 === 1;
const half = (w, d, yaw) => (quarter(yaw) ? { w: d / 2, d: w / 2 } : { w: w / 2, d: d / 2 });
const point = (s) => ({ x: s.x, z: s.z, w: 0, d: 0 });
/** ระยะห่างระหว่างสี่เหลี่ยมสองอัน (w d เป็นครึ่งกว้าง/ลึก) · 0 ถ้าซ้อนกัน */
const gapOf = (a, b) => Math.hypot(Math.max(0, Math.abs(a.x - b.x) - a.w - b.w), Math.max(0, Math.abs(a.z - b.z) - a.d - b.d));
const fixedRect = (o) => ({ x: o.x, z: o.z, ...half(o.w, o.d, o.yaw) });

/** ปัดตามตาราง GARDEN.grid */
export function snap(x, z) {
  const g = GARDEN.grid, s = (v) => Math.round(v / g) * g + 0;
  return { x: s(x), z: s(z) };
}

/** ครึ่งกว้าง/ลึกของแปลง ณ ตำแหน่งและมุม · หมุน 90° สลับ w/d */
export function bedRect({ x, z, yaw = 0 }) {
  return { x, z, ...half(BED.w, BED.d, yaw) };
}

function sampleGrid(rect) {
  const out = [];
  for (let i = 0; i <= SAMPLES; i++) {
    for (let j = 0; j <= SAMPLES; j++) {
      out.push({ x: rect.x + (i / SAMPLES * 2 - 1) * rect.w, z: rect.z + (j / SAMPLES * 2 - 1) * rect.d });
    }
  }
  return out;
}

const fenceGap = (r) => LAND.plot - Math.max(Math.abs(r.x) + r.w, Math.abs(r.z) + r.d);
const pathGap = (r, P) => Math.min(...sampleGrid(r).map((p) => P.pathOf(p))) - (GARDEN.pathHalf ?? 0);
const pondGap = (r) => (sampleGrid(r).some((p) => isWet(p.x, p.z)) ? -1 : gapOf(r, point(PLACE.pond)) - PLACE.pond.r);
const circleGap = (r, o) => gapOf(r, point(o)) - (o.r ?? 0);
const minGap = (r, list) => Math.min(Infinity, ...list.map((o) => circleGap(r, o)));

/** ต้นไม้ทั้งหมดที่เป็นอุปสรรค : ต้นเดิมของที่ดิน (ส้ม) + ที่ผู้เล่นปลูก */
const treesOf = (P, site) => [...(P.trees ?? []).map((t) => ({ ...t, kind: 'orange' })), ...(site.trees ?? [])];
const trunkOf = (t) => GARDEN.fruit[t.kind]?.trunk ?? t.r ?? 0;
const treeGap = (r, trees) => Math.min(Infinity, ...trees.map((t) => gapOf(r, point(t)) - trunkOf(t) - GARDEN.clear.tree));
const bedGap = (r, beds) => Math.min(Infinity, ...beds.map((b) => gapOf(r, bedRect(b)) - GARDEN.clear.bed));

/** [เหตุผล, ช่องว่างจริง, ช่องว่างขั้นต่ำ] เรียงตามลำดับความสำคัญของ reason · grow = รัศมีลำต้นที่ต้องเผื่อเพิ่ม */
function rules(r, grow, site) {
  const { clear } = GARDEN, P = site.P, hard = [...(P.rocks ?? []), ...(P.logs ?? [])];
  return [
    ['fence', fenceGap(r), 0],
    ['house', gapOf(r, fixedRect(PLACE.house)), clear.house + grow],
    ['shed', gapOf(r, fixedRect(PLACE.shed)), clear.house + grow],
    ['path', pathGap(r, P), clear.path + grow],
    ['pond', pondGap(r), clear.pond + grow],
    ['yard', minGap(r, site.yard ?? YARD_BLOCKS), clear.yard + grow],
    ['yard', minGap(r, site.props ?? []), clear.prop + grow],
    ['rock', minGap(r, hard), clear.rock + grow],
    ['tree', treeGap(r, treesOf(P, site)), grow],
    ['bed', bedGap(r, site.beds ?? []), grow],
  ];
}

const firstBlock = (r, grow, site) => rules(r, grow, site).find(([, gap, need]) => gap < need - EPS)?.[0] ?? null;
const verdict = (reason, shaded) => (reason ? { ok: false, tone: 'no', reason } : shaded ? { ok: true, tone: 'shade', reason: 'shade' } : { ok: true, tone: 'ok', reason: null });
export const canopyHit = (r, trees) => trees.some((t) => gapOf(r, point(t)) < (t.canopy ?? GARDEN.fruit[t.kind]?.canopy ?? 0) - EPS);
const shadedByTrees = (r, P, site) => canopyHit(r, treesOf(P, site));

/** ตรวจวางแปลง · spot {x,z,yaw} · site {P, beds, trees, props} → { ok, tone:'ok'|'shade'|'no', reason } */
export function checkBed(spot, site) {
  const r = bedRect(spot), reason = firstBlock(r, 0, site);
  return verdict(reason, !reason && shadedByTrees(r, site.P, site));
}

/** ตารางพื้นสำหรับแสดงก่อนวาง : ช่องสี่เหลี่ยมขนาด GARDEN.cell ศูนย์กลาง (x,z) ใช้กฎเดียวกับแปลง → { tone, reason } */
export function cellState(x, z, site) {
  const h = GARDEN.cell / 2, r = { x, z, w: h, d: h }, reason = firstBlock(r, 0, site);
  return verdict(reason, !reason && shadedByTrees(r, site.P, site));
}
/** ศูนย์กลางทุกช่องของตารางภายในรั้ว */
export function cellCenters() {
  const n = Math.floor(LAND.plot * 2 / GARDEN.cell), out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push({ x: -LAND.plot + (i + 0.5) * GARDEN.cell, z: -LAND.plot + (j + 0.5) * GARDEN.cell });
  return out;
}

const spaceTo = (spot, kind, trees) => trees.find((t) => {
  const both = GARDEN.fruit[t.kind] && GARDEN.fruit[kind];
  const need = both ? GARDEN.fruit[kind].spacing : GARDEN.clear.tree + (t.r ?? 0);
  return Math.hypot(spot.x - t.x, spot.z - t.z) < need - EPS;
});
const bedShaded = (spot, kind, beds) => beds.some((b) => gapOf(point(spot), bedRect(b)) < GARDEN.fruit[kind].canopy - EPS);

/** ตรวจวางไม้ผล · kind 'apple' | 'orange' | อื่น ๆ · ค่าตอบเหมือน checkBed */
export function checkTree(spot, kind, site) {
  const fruit = GARDEN.fruit[kind], grow = fruit?.trunk ?? 0, r = point(spot);
  const reason = firstBlock(r, grow, site) ?? (spaceTo(spot, kind, treesOf(site.P, site)) ? 'tree' : null);
  return verdict(reason, !reason && !!fruit && bedShaded(spot, kind, site.beds ?? []));
}

/** ระยะตรงและจำนวนท่อ (ปัดขึ้นตาม GARDEN.water.pipeLength) */
export function pipeRun(from, to) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  return { length, pipes: Math.ceil(length / GARDEN.water.pipeLength - EPS) };
}
export const canReach = (from, to) => pipeRun(from, to).length <= GARDEN.water.reach + EPS;

/** ระยะโตของไม้ผล 0..5 ตามวันที่ปลูกมา (GARDEN.growDays) */
export function fruitStage(day) {
  return Math.max(0, GARDEN.growDays.filter((d) => day >= d).length - 1);
}

/** จำนวนแปลงเทียบเพดาน GARDEN.bedMax */
export const countBeds = (beds) => ({ count: beds.length, max: GARDEN.bedMax, full: beds.length >= GARDEN.bedMax });
