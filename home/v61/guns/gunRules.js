// gunRules.js — กติกาอาวุธยิง : บรรจุ เล็ง ยิง ลูกที่บิน และลูกธนูที่เก็บคืนได้ · ตรรกะล้วน เดินทีละ tick 1/60 จาก huntingWorld.js
// เซฟ : g.arms[id] = { loaded, cocked? } · g.sites.hunting.shafts = [{ id, kind, x, y (เหนือพื้น), z, yaw, tilt }] · box.shots = นับนัด (เลขตั้งต้นสุ่ม)
// ทุกคำสั่งคืนทันที เหตุการณ์ออกมาทาง tick() : { type:'gun-shot', id, from, ends, yaw } · { type:'gun-step', step, sound } · { type:'gun-sound', sound } · { type:'gun-hit', x, z, killed } · { type:'shaft-land', … } · { type:'gun-dry', id }
// env = { g, S, box, held(), hero(), moving(), animals(), defOf(a), strike(a, wp) → { killed, ev }, noise(at, radius, except), shot() }
import { rng } from '../animalWander.js';
import { add, gain, has } from '../bag.js';
import { WATER } from '../configHuntPlay.js';
import { AFTER, AMMO, BOW, CROSSBOW, GUNS, GUN_IDS, PISTOL, SHAFT, SHOT, SHOTGUN, STEPS } from './configGuns.js';
import { AIMS, newAim } from './gunAim.js';
import { firstHit, flyStep, launch, traceRay } from './gunShot.js';

const DT = 1 / 60, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MISSILE = Object.freeze([BOW, CROSSBOW]);

/* ---------- เซฟ ---------- */
export const armOf = (g, id) => { g.arms ??= {}; const a = g.arms[id] ??= { loaded: 0 }; a.loaded = Math.max(0, Math.min(GUNS[id].cap, Math.floor(Number(a.loaded) || 0))); return a; };
const fits = (p) => (p?.kind === AMMO[BOW] || p?.kind === AMMO[CROSSBOW]) && [p.x, p.z, p.y, p.yaw, p.tilt].every(Number.isFinite);
export function openShafts(box) { if (box.shafts) box.shafts = (Array.isArray(box.shafts) ? box.shafts : []).filter(fits).slice(-SHAFT.keep).map((p, i) => ({ ...p, id: i })); }
const NONE = Object.freeze([]);
export const shaftsOn = (box) => box?.shafts ?? NONE;
export function pickShaft(g, box, id) {
  const i = shaftsOn(box).findIndex((p) => p.id === id);
  if (i < 0) return [];
  const [p] = box.shafts.splice(i, 1); add(g, p.kind, 1);
  return [gain(p.kind, 1), { type: 'things' }];
}

/* ---------- ขั้นบรรจุ ---------- */
/** ขั้นถัดไปหลังจบ last (null = เพิ่งเริ่ม) · null = บรรจุเสร็จ */
export function nextStep(id, last, arm, reserve, dry) {
  const T = STEPS[id], more = arm.loaded < GUNS[id].cap && reserve > 0;
  if (id === PISTOL) return { null: T.out, out: T.fetch, fetch: T.in, in: dry ? T.rack : null }[last] ?? null;
  if (id === SHOTGUN) return last === null ? T.tip : last === 'rack' ? null : last === 'level' ? (dry ? T.rack : null) : more ? T.shell : T.level;
  if (id === BOW) return last === null ? T.reach : last === 'reach' ? T.nock : null;
  if (last === null) return arm.cocked ? T.lift : T.foot;
  return { foot: T.pull, pull: T.lift, lift: reserve > 0 ? T.bolt : null }[last] ?? null;
}

export function createGuns(env) {
  const { g, S, box } = env, queue = [], flying = [];
  const s = { id: null, aiming: false, p: null, yaw: 0, a: newAim(), step: null, t: 0, wait: 0, dry: false, kind: null, stop: false };
  const spec = () => GUNS[s.id], arm = () => armOf(g, s.id), reserve = () => has(g, AMMO[s.id]);
  const away = () => (s.p ? dist(s.p, env.hero()) : spec().range), ctx = () => ({ spec: spec(), yaw: s.yaw, away: Math.max(SHOT.close, away()), moving: env.moving() });
  const roll = () => rng((Math.imul(++box.shots, 19349663) ^ Math.imul(g.day ?? 1, 73856093)) >>> 0);
  const say = (e) => { queue.push(e); return true; };

  /* ---------- บรรจุ ---------- */
  function enter(step, kind) {
    s.step = step; s.t = 0; s.kind = kind;
    if (step.sound) say({ type: 'gun-step', step: step.id, sound: step.sound });
  }
  function endLoad() { s.step = null; s.kind = null; s.dry = false; s.stop = false; }
  /** ลูกซองใส่ทีละนัด : หยุดแค่ที่ใส่แล้วได้ */
  const halt = () => { if (s.id === SHOTGUN) s.stop = true; };
  const canLoad = () => !!s.id && !s.step && arm().loaded < spec().cap && (reserve() > 0 || (s.id === CROSSBOW && !arm().cocked));
  function reload() {
    if (!canLoad()) return false;
    if (s.aiming) letGo();
    s.dry = arm().loaded === 0; s.stop = false; enter(nextStep(s.id, null, arm(), reserve(), s.dry), 'load');
    return true;
  }
  const GIVES = {
    fill() { const n = Math.min(spec().cap - arm().loaded, reserve()); arm().loaded += n; add(g, AMMO[s.id], -n); },
    one() { if (reserve() <= 0) return; arm().loaded++; add(g, AMMO[s.id], -1); },
    cock() { arm().cocked = true; },
  };
  function stepOn() {
    s.t += DT;
    if (s.t < s.step.t) return;
    const { id, end, gives } = s.step;
    if (gives) GIVES[gives]();
    if (end) say({ type: 'gun-step', step: id, sound: end });
    const next = s.kind === 'after' ? null : nextStep(s.id, id, arm(), s.stop ? 0 : reserve(), s.dry);
    if (next) enter(next, 'load'); else endLoad();
  }

  /* ---------- เล็งและยิง ---------- */
  function letGo() { s.aiming = false; s.p = null; }
  /** ยกขึ้นเล็ง · false = ตอนนี้เล็งไม่ได้ (กำลังบรรจุ) · fresh = เพิ่งกด (ลูกซองที่ใส่ลูกค้างอยู่หยุดใส่) · กดค้างไว้เรียกซ้ำทุกเฟรมได้ */
  function begin(fresh = false) {
    if (!s.id || s.aiming) return s.aiming;
    if (s.step && s.kind === 'load') { if (fresh) halt(); return false; }
    if (s.id === BOW && !arm().loaded) { if (!reload() && s.wait <= 0) { s.wait = 1.2; say({ type: 'gun-dry', id: s.id }); } return false; }
    s.aiming = true; AIMS[s.id].begin(s.a);
    return true;
  }
  /** จุดบนพื้นที่ชี้อยู่ · yaw = ทิศที่ตัวเราหัน ใช้เมื่อชี้ใกล้ตัวเกินไป */
  function point(p, yaw) {
    const h = env.hero(); s.p = p ? { x: p.x, z: p.z } : null;
    if (p && dist(p, h) > SHOT.close) s.yaw = Math.atan2(p.x - h.x, p.z - h.z); else if (yaw !== undefined) s.yaw = yaw;
  }
  /** เหนี่ยวไก · ธนู = ปล่อยสาย · true = ยิงออก */
  function fire() {
    if (!s.id || s.wait > 0) return false;
    if (s.step) { if (s.kind === 'load') halt(); return false; }
    const A = AIMS[s.id], c = ctx();
    if (s.id === BOW && (!s.aiming || !A.ready(s.a, c))) { letGo(); return false; }
    if (!arm().loaded) { s.wait = SHOT.dry; say({ type: 'gun-dry', id: s.id }); reload(); return false; }
    if (!s.aiming) A.begin(s.a);
    arm().loaded--; if (s.id === CROSSBOW) arm().cocked = false;
    box.shots = Number.isInteger(box.shots) ? box.shots : 0;
    const out = A.shots(s.a, c, roll()), h = env.hero();
    env.shot(); s.wait = spec().gap;
    if (out.fly) shoot(h, out.fly, c); else blast(h, out.rays, c);
    env.noise(h, spec().noise, null);
    if (s.id === BOW) letGo();
    if (AFTER[s.id]) enter(STEPS[s.id][AFTER[s.id]], 'after');
    return true;
  }
  /** กระสุนถึงทันที : รวมแรงของทุกเม็ดต่อหนึ่งตัว */
  function blast(h, rays, c) {
    const sum = new Map(), ends = rays.map(({ yaw, power }) => {
      const wall = traceRay(S, h, yaw, c.spec.range, c.away), hit = firstHit(env.animals(), h, yaw, wall.d, env.defOf, c.spec.lift);
      if (!hit) return wall;
      sum.set(hit.a, (sum.get(hit.a) ?? 0) + power);
      return { x: hit.a.x, z: hit.a.z, y: S.footY(hit.a.x, hit.a.z) + (hit.a.lift ?? 0) + SHOT.aimUp, d: hit.d, on: 'body' };
    });
    say({ type: 'gun-shot', id: s.id, yaw: c.yaw, from: { x: h.x, z: h.z }, ends });
    for (const [a, power] of sum) wound(a, power);
  }
  function shoot(h, o, c) {
    flying.push({ ...launch(S, h, { ...o, aimAt: c.away }), id: s.id, kind: AMMO[s.id], power: c.spec.power, n: box.shots });
    say({ type: 'gun-shot', id: s.id, yaw: o.yaw, from: { x: h.x, z: h.z }, ends: [] });
  }
  function wound(a, power, id = s.id) {
    const at = { x: a.x, z: a.z }, res = env.strike(a, { id, power, spearStays: false });
    say({ type: 'gun-hit', ...at, y: S.footY(at.x, at.z) + (a.lift ?? 0), killed: res.killed });
    queue.push(...res.ev); if (res.killed) say({ type: 'things' });
    return res;
  }

  /* ---------- ลูกที่บิน ---------- */
  function drop(f, p, stuck) {
    if (S.streamOf(p) < WATER && !S.onBridge(p.x, p.z)) return say({ type: 'splash', x: p.x, z: p.z, power: 0.3 });
    const list = box.shafts ??= [], ground = S.footY(p.x, p.z);
    list.push({ id: 1 + Math.max(-1, ...list.map((q) => q.id)), kind: f.kind, x: p.x, z: p.z, y: stuck ? Math.max(0, p.y - ground) : 0, yaw: f.yaw, tilt: stuck ? 0.06 : 1.02 });
    if (list.length > SHAFT.keep) list.shift();
    return say({ type: 'shaft-land', x: p.x, z: p.z, y: stuck ? p.y : ground, on: stuck ? 'tree' : 'ground' });
  }
  function landed(f, r) {
    const p = f.at;
    if (!r.a) { drop(f, p, r.on === 'tree'); env.noise(p, GUNS[f.id].noise, null); return say({ type: 'things' }); }
    const side = { x: r.a.x + Math.cos(f.yaw) * SHAFT.beside, z: r.a.z - Math.sin(f.yaw) * SHAFT.beside, y: 0 }, res = wound(r.a, f.power, f.id);
    drop(f, side, false); env.noise(r.a, GUNS[f.id].noise, res.killed ? r.a.id : null);
    return say({ type: 'things' });
  }
  function fly() {
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i], r = flyStep(S, f, DT, env.animals(), env.defOf); if (r) { flying.splice(i, 1); landed(f, r); } }
  }

  /** วางมือ : เลิกเล็ง เลิกบรรจุ (ขั้นที่จบแล้วยังนับ) */
  function cancel() { letGo(); if (s.step) endLoad(); }
  function swap(id) { cancel(); s.id = id; s.a = newAim(); s.wait = 0; if (id) armOf(g, id); }
  function tick() {
    const id = env.held(); if (id !== s.id) swap(GUN_IDS.includes(id) ? id : null);
    if (s.wait > 0) s.wait -= DT;
    if (s.step) stepOn();
    if (s.id) { if (s.aiming || s.id === PISTOL) AIMS[s.id].tick(s.a, ctx(), DT); if (s.id === BOW && !s.step && !arm().loaded && reserve() > 0 && s.wait <= 0) reload(); }
    fly();
    return queue.splice(0);
  }
  return {
    tick, begin, point, fire, reload, cancel, letGo, canLoad, flying: () => flying,
    /** ให้ภาพและท่า : step = { id, k 0..1, t } | null */
    view() {
      if (!s.id) return null;
      return { id: s.id, aiming: s.aiming, yaw: s.yaw, loaded: arm().loaded, cocked: !!arm().cocked || (s.id === CROSSBOW && arm().loaded > 0), cap: spec().cap, reserve: reserve(), step: s.step && { id: s.step.id, k: Math.min(1, s.t / s.step.t), t: s.step.t, kind: s.kind }, shape: s.aiming ? AIMS[s.id].shape(s.a, ctx()) : null };
    },
    /** เดินได้กี่ส่วน */
    pace: () => (!s.id ? 1 : s.step && s.kind === 'load' ? s.step.walk : s.aiming ? spec().slow : 1),
    pause: () => { if (s.step && s.kind === 'load') endLoad(); },
  };
}
