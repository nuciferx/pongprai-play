// placeRules.js — กติกาวางของ : จุดไหนวางได้ จุดที่แนะนำ งานวาง และงานรื้อ · ตรรกะล้วน ใช้ร่วมกันทุกชนิดใน PLACE_KINDS
// ของที่วางแล้ว = g.placed [{ id, kind, map, x, z, yaw, until? }] · spot = { x, z } · at = จุดยืนของตัวเรา
import { add, gain, say } from '../bag.js';
import { ITEM } from '../config.js';
import { HUNT, HUNT_TRAIL_HALF } from '../configHunting.js';
import { RADIUS } from '../heroMove.js';
import { toLine } from '../plot.js';
import { siteThings } from '../siteRules.js';
import { CRAFT_TEXT, RECIPES } from './configCraft.js';
import { JUNK_PILES } from './configJunk.js';
import { PLACE, PLACE_ACT, PLACE_EVENT, PLACE_KINDS, PLACE_TEXT as T } from './configPlace.js';
import { allTown, inTown } from './townSpot.js';
import { circlesOf } from './junkRules.js';
import { STONE_SPOTS } from './configStone.js';
import { BUSH_SPOTS } from './configBush.js';
import { TINDER_SPOTS } from './configTinder.js';
import { pay, planOf, recipeOf } from './craftRules.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const placedAt = (g, map) => g.placed.filter((p) => p.map === map);
export const placedById = (g, id) => g.placed.find((p) => p.id === id) ?? null;
/** สูตรที่จบด้วยการวางของชนิดนี้ */
export const recipeFor = (kind) => Object.keys(RECIPES).find((id) => RECIPES[id].out.place === kind) ?? null;

/* ---------- วางได้ไหม ---------- */
/** เหตุที่วางชนิดนี้บนแผนที่นี้ไม่ได้เลย (ตรวจก่อนเริ่มเลือกจุด) · วางได้ = null */
export function placeBlocked(g, S, kind) {
  const { name, max } = PLACE_KINDS[kind];
  if (allTown(S)) return T.town(name);
  return placedAt(g, S.id).filter((p) => p.kind === kind).length >= max ? T.max(name) : null;
}
const rim = (spot, r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: spot.x + Math.sin(k * Math.PI / 4) * r, z: spot.z + Math.cos(k * Math.PI / 4) * r }));
/** ขอบของทุ่ง (ผังที่ไม่บอก S.bounds) */
const EDGE = Object.freeze({ x0: -HUNT.limit, x1: HUNT.limit, z0: -HUNT.limit, z1: HUNT.limit });
function outside(S, p, r) {
  const b = S.bounds ?? EDGE;
  return p.x < b.x0 + r || p.x > b.x1 - r || p.z < b.z0 + r || p.z > b.z1 - r;
}
/** ทาง : ลานใช้เส้นถนน S.roads · ทุ่งใช้ S.trailOf */
const onRoad = (S, p, r) => S.trailOf?.(p) < HUNT_TRAIL_HALF + r || Object.values(S.roads ?? {}).some((l) => toLine(p, l.points.map((q) => [q.x, q.z])) < l.width / 2 + r);
const wet = (S, spot, r) => !!S.isWet && [spot, ...rim(spot, r + RADIUS)].some((p) => S.isWet(p.x, p.z));
const doorsOf = (S) => [S.start, S.exit, ...(S.doors ?? []), ...Object.values(S.arrive ?? {})].filter(Boolean);
const pilesOn = (S) => Object.values(JUNK_PILES).filter((p) => p.map === S.id).flatMap(circlesOf);
/** ของที่ใช้ได้บนแผนที่ : ของเก็บครั้งเดียวที่เก็บไปแล้วไม่นับ */
function usable(g, S) {
  const got = g.sites[S.id]?.got ?? [], gone = (t) => t.kind === 'find' && !S.finds[t.i].nights && got[t.i] === 0;
  return [
    ...siteThings(S).filter((t) => !gone(t)), ...[S.camp, S.sit, S.horse, S.post].filter(Boolean),
    ...pilesOn(S), ...(STONE_SPOTS[S.id] ?? []), ...(TINDER_SPOTS[S.id] ?? []), ...(BUSH_SPOTS[S.id] ?? []),
    ...g.drops.filter((d) => d.where === S.id),
  ];
}
const inYard = (S, p, r) => (S.keep ?? []).some((b) => p.x > b.x0 - r && p.x < b.x1 + r && p.z > b.z0 - r && p.z < b.z1 + r);
const touching = (g, S, p, r) => placedAt(g, S.id).some((q) => gap(p, q) < r + PLACE_KINDS[q.kind].r + PLACE.things / 2);
function blocked(S, spot, r) {
  const p = { x: spot.x, z: spot.z };
  S.blocks(r)(p, { ...p });
  return gap(p, spot) > 1e-3;
}
function steep(S, spot, r) {
  const h = [spot, ...rim(spot, r)].map((p) => S.height(p.x, p.z));
  return (Math.max(...h) - Math.min(...h)) / (2 * r) > PLACE.slope;
}

/** สิ่งกีดขวางของที่วางแล้วทุกชิ้น : ดัน p ออกจากวง */
export function pushOut(p, c, r) {
  const d = gap(p, c);
  if (d >= r) return;
  if (d) { p.x = c.x + (p.x - c.x) / d * r; p.z = c.z + (p.z - c.z) / d * r; } else p.x = c.x + r;
}
export function placedBlock(g, map, p, radius) {
  for (const q of g.placed) if (q.map === map && PLACE_KINDS[q.kind]?.solid) pushOut(p, q, PLACE_KINDS[q.kind].r + radius);
}

/* ---------- ไม่ขังตัวเรา : เดินเติมช่องรอบตัว ก่อนและหลังวาง ---------- */
const GRID = Object.freeze({ step: 0.25, half: 13, lose: 6 });   // ช่องกว้าง step ครึ่งด้าน half ช่อง (≈ 3.25 หน่วย) · lose = ช่องที่หายได้ (ซอกเล็ก ๆ)
const STEPS = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);
function flood(open, from) {
  const seen = new Set([from]), queue = [from], side = 2 * GRID.half + 1;
  while (queue.length) {
    const id = queue.pop(), i = id % side, j = Math.floor(id / side);
    for (const [a, b] of STEPS) {
      const x = i + a, z = j + b, next = z * side + x;
      if (x < 0 || z < 0 || x >= side || z >= side || seen.has(next) || !open[next]) continue;
      seen.add(next); queue.push(next);
    }
  }
  return seen;
}
/** วางวงรัศมี r ที่ spot แล้วพื้นที่ที่ตัวเราเดินถึงแหว่งไปเกินตัวของมันเองไหม */
function traps(g, S, spot, r, at) {
  const side = 2 * GRID.half + 1, piles = pilesOn(S), base = S.blocks(RADIUS), open = [], after = [];
  for (let id = 0; id < side * side; id++) {
    const c = { x: at.x + (id % side - GRID.half) * GRID.step, z: at.z + (Math.floor(id / side) - GRID.half) * GRID.step }, p = { ...c };
    for (const c of piles) pushOut(p, c, c.r + RADIUS);
    placedBlock(g, S.id, p, RADIUS); base(p, { ...c });
    open[id] = gap(p, c) < 1e-3; after[id] = open[id] && gap(c, spot) >= r + RADIUS;
  }
  const mid = GRID.half * side + GRID.half; open[mid] = after[mid] = true;
  const was = flood(open, mid), now = flood(after, mid);
  let lost = 0; for (const id of was) if (after[id] && !now.has(id)) lost++;
  return lost > GRID.lose;
}

/** เหตุที่วางตรงนี้ไม่ได้ (ข้อความให้ผู้เล่น) · วางได้ = null · ไม่ส่ง at = ไม่ตรวจระยะกับตัวเรา */
export function placeCheck(g, S, kind, spot, at = null) {
  const { r, solid } = PLACE_KINDS[kind], all = placeBlocked(g, S, kind);
  if (all) return all;
  if (at && gap(at, spot) > PLACE.reach + 0.05) return T.far;
  if (at && solid && gap(at, spot) < r + RADIUS) return T.close;
  if (inTown(S, spot)) return T.town(PLACE_KINDS[kind].name);
  if (outside(S, spot, r)) return T.edge;
  if (wet(S, spot, r) || S.onBridge?.(spot.x, spot.z)) return T.water;
  if (doorsOf(S).some((d) => gap(d, spot) < (d.r ?? 0) + r + PLACE.travel)) return T.travel;
  if (onRoad(S, spot, r)) return T.road;
  if (usable(g, S).some((t) => gap(t, spot) < (t.r ?? 0) + r + PLACE.things)) return T.things;
  if (blocked(S, spot, r) || inYard(S, spot, r) || touching(g, S, spot, r)) return T.block;
  if (steep(S, spot, r)) return T.slope;
  return at && solid && traps(g, S, spot, r, at) ? T.trap : null;
}

/** ดึงจุดที่ชี้ให้อยู่ในระยะมือ และไม่ทับตัวเรา */
export function clampSpot(kind, spot, at, yaw) {
  const least = PLACE_KINDS[kind].r + RADIUS + 0.06, d = gap(spot, at), k = Math.min(PLACE.reach, Math.max(least, d));
  const dir = d > 1e-3 ? { x: (spot.x - at.x) / d, z: (spot.z - at.z) / d } : { x: Math.sin(yaw), z: Math.cos(yaw) };
  return { x: at.x + dir.x * k, z: at.z + dir.z * k };
}
export const frontSpot = (kind, at, yaw) => clampSpot(kind, { x: at.x + Math.sin(yaw) * PLACE.front, z: at.z + Math.cos(yaw) * PLACE.front }, at, yaw);
const FAN = Object.freeze([0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.75, -1.75, 2.3, -2.3, Math.PI]);
/** จุดใกล้ตัวที่วางได้ : ตรงหน้าก่อน แล้วกวาดออกข้าง · ไม่มีเลย = ตรงหน้า (เงาแดงพร้อมเหตุ) */
export function findSpot(g, S, kind, at, yaw) {
  for (const turn of FAN) for (const far of [PLACE.front, PLACE.reach, PLACE_KINDS[kind].r + RADIUS + 0.2]) {
    const spot = { x: at.x + Math.sin(yaw + turn) * far, z: at.z + Math.cos(yaw + turn) * far };
    if (!placeCheck(g, S, kind, spot, at)) return spot;
  }
  return frontSpot(kind, at, yaw);
}

/* ---------- งานวางและรื้อ (รูป offer ผ่าน press ของ siteMain.js) ---------- */
/** once = กดปุ่มค้างไม่ลงมือซ้ำเอง */
export function placeOffer(g, S, { kind, recipe = recipeFor(kind), spot, yaw, at }) {
  const r = recipeOf(recipe), work = planOf(g, r), stop = placeCheck(g, S, kind, spot, at);
  return { kind: PLACE_ACT.here, i: kind, recipe, spot, yaw, from: { x: at.x, z: at.z }, at: { ...spot }, label: T.here, anim: r.anim, tool: null, ms: work.ms, min: work.min, once: true, ...(stop ? { stop } : {}) };
}
/** ท่าวางจบ : ตรวจจุดซ้ำ แล้วหักของกับวางพร้อมกัน */
export function placeNow(g, S, o) {
  const why = placeCheck(g, S, o.i, o.spot, o.from);
  if (why) return [say(why)];
  const paid = pay(g, recipeOf(o.recipe));
  if (!paid) return [say(CRAFT_TEXT.short)];
  const id = g.placed.reduce((n, p) => Math.max(n, p.id), 0) + 1;
  g.placed.push({ id, kind: o.i, map: S.id, x: o.spot.x, z: o.spot.z, yaw: o.yaw });
  return [...paid, { type: PLACE_EVENT.placed, id, kind: o.i, sound: 'build' }];
}
/** ของที่คืนเมื่อรื้อชิ้นนี้ : ยังไม่ได้ใช้ = ครบตามสูตร */
export function backOf(p) {
  const kind = PLACE_KINDS[p.kind];
  return kind.untouched?.(p) ? RECIPES[recipeFor(p.kind)].use : kind.back;
}
/** แถวรื้อในการ์ดของชนิดใดก็ได้ */
export function takeRow(p) {
  const back = Object.entries(backOf(p)).map(([id, n]) => `${ITEM[id]} ×${n}`).join(' + ');
  return { id: PLACE_ACT.take, label: T.take(PLACE_KINDS[p.kind].name), sub: back ? `${T.back} ${back}` : T.none, ok: true, offer: takeOffer(p) };
}
export const takeOffer = (p) => ({ kind: PLACE_ACT.take, i: p.id, at: { x: p.x, z: p.z }, label: T.take(PLACE_KINDS[p.kind].name), anim: 'gather', tool: null, ms: PLACE_KINDS[p.kind].takeMs });
export function takeNow(g, id) {
  const p = placedById(g, id);
  if (!p) return [];
  const back = Object.entries(backOf(p));
  g.placed.splice(g.placed.indexOf(p), 1);
  for (const [item, n] of back) add(g, item, n);
  return [{ type: PLACE_EVENT.taken, id, kind: p.kind, sound: 'clank' }, ...back.map(([item, n]) => gain(item, n))];
}
