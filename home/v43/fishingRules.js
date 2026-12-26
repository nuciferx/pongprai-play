// fishingRules.js — กติกาตกปลาปุ่มเดียว : เหวี่ยง → รอ (ทุ่นกระตุกหลอกกดไม่เป็นอะไร) → ทุ่นจม กดหนึ่งครั้ง (ไม่ทัน = ทุ่นลอยขึ้น รอรอบใหม่เอง) → กดค้างดึง · ปลาดิ้นดึงไม่เข้า ฝืนเกิน 3 วิสายหลุด ปล่อยตอนดิ้น = พักคันเร็วขึ้น → ได้ปลา · ตรรกะล้วน ไม่รู้จัก DOM/Three ไม่ใช้ Math.random/Date
// F = createFishing(g, S) → { state, shoals, offer, down, up, cancel, step, timers } (สัญญา F ใน design/hunting_v2_fishing.md)
// S ที่ใช้ : streamX(z) · isWet?(x,z) · ก้าวคงที่ 60 tick/วินาที (ผลเท่ากันที่ 30/60 FPS) · ช่วงเวลาเป็นจำนวนเต็ม tick
// เซฟ g.sites.hunting.fishing = { day, caught:{W1,W2,W3}, casts, taught } · ค้างกลางตอนเซฟ = กลับ idle (รันไทม์ไม่เก็บ) · ซ่อมข้อมูลเพี้ยนเงียบ ๆ
import { add, gain, say } from './bag.js';
import { FISH, FISH_ITEM, FISH_ORDER, HINT, HINT_BLOCK, HINT_FIRST, LABEL, POOLS, TEXT, TIME } from './configFishing.js';
import { dayOf } from './ch1/mode.js';

const RATE = TIME.rate, T = (s) => Math.round(s * RATE);
const TICK = 1 / RATE, EPS = 1e-6;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, k) => a + (b - a) * k;
const posInt = (n, max) => (Number.isFinite(n) ? clamp(Math.floor(n), 0, max) : 0);

/** ตัวสุ่มจาก seed จำนวนเต็ม (วัน, วัง, ครั้งที่, เกลือ) → () => [0,1) · ไม่พึ่งเวลาจริง */
function seeded(...ints) {
  let h = 0x9e3779b9;
  for (const n of ints) { h = Math.imul(h ^ (n | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (rng, [lo, hi]) => lo + (hi - lo) * rng();

/* ---------- เซฟ ---------- */
const freshSave = (day) => ({ day, caught: Object.fromEntries(POOLS.map((p) => [p.id, 0])), casts: 0, taught: 0 });
/** อ่านเซฟ (ซ่อมถ้าเพี้ยน) · วันไม่ตรง = เริ่มโควตาใหม่ (ข้ามหลายวันก็ชุดเดียว) · → { b, rolled } */
function readBox(g) {
  g.sites ??= {};
  const site = (g.sites.hunting && typeof g.sites.hunting === 'object') ? g.sites.hunting : (g.sites.hunting = {});
  const day = Number.isFinite(dayOf(g)) ? Math.floor(dayOf(g)) : 1;
  let b = site.fishing;
  if (!b || typeof b !== 'object' || Array.isArray(b)) { site.fishing = freshSave(day); return { b: site.fishing, rolled: true }; }
  const caught = (b.caught && typeof b.caught === 'object' && !Array.isArray(b.caught)) ? b.caught : {};
  b.caught = Object.fromEntries(POOLS.map((p) => [p.id, posInt(caught[p.id], TIME.quota)]));
  b.casts = posInt(b.casts, 1e6); b.taught = b.taught ? 1 : 0;
  if (b.day === day) return { b, rolled: false };
  b.day = day; b.casts = 0; b.caught = freshSave(day).caught;
  return { b, rolled: true };
}

/** ชนิดปลาที่กินตอนนี้ในวัง : วังตรง + ชั่วโมงอยู่ในช่วง [เริ่ม, จบ) */
export function kindsAt(poolId, min) {
  if (!Number.isFinite(min)) return [];
  const h = min / 60;
  return FISH_ORDER.filter((k) => FISH[k].pools.includes(poolId) && FISH[k].hours.some(([a, z]) => h >= a && h < z));
}

export function createFishing(g, S) {
  const st = { mode: 'idle', pool: null, bobber: { x: 0, z: 0, dip: 0 }, fish: null, reel: 0, strain: 0 };
  const shoals = POOLS.map((p) => ({ pool: p.id, left: TIME.quota, quiet: 0 }));
  const quietT = POOLS.map(() => 0), queue = [];
  let held = false, acc = 0, hero = { x: 0, z: 0 }, run = null, smooth = 0;

  const centerOf = (p) => ({ x: S.streamX ? S.streamX(p.z) : 0, z: p.z });
  const wet = (p) => !!S.isWet && S.isWet(p.x, p.z);
  const poolAt = (p) => (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || wet(p) ? -1 : POOLS.findIndex((q) => dist(p, centerOf(q)) <= TIME.reach + EPS));
  const say1 = (text) => queue.push(say(text));

  function toIdle() {
    Object.assign(st, { mode: 'idle', pool: null, fish: null, reel: 0, strain: 0 }); Object.assign(st.bobber, { x: 0, z: 0, dip: 0 });
    run = null; smooth = 0;
  }
  /** พลาด : ไม่เสียของ วังเงียบ */
  function miss(text) {
    quietT[run.pi] = T(TIME.quiet); say1(text); toIdle();
  }
  function box() {
    const { b, rolled } = readBox(g);
    if (rolled) { quietT.fill(0); if (st.mode !== 'idle') toIdle(); }
    shoals.forEach((s, i) => { s.left = TIME.quota - b.caught[s.pool]; s.quiet = quietT[i] / RATE; });
    return b;
  }

  /* ---------- เหวี่ยง ---------- */
  /** กำหนดทั้งรอบตอนเหวี่ยงจาก seed (วัน, วัง, ครั้งที่) */
  function planCast(b, pi, kind) {
    const rng = seeded(dayOf(g), pi, b.casts), center = centerOf(POOLS[pi]);
    const wait = planWait(rng), spot = { x: center.x + (rng() * 2 - 1) * TIME.spotX, z: center.z + (rng() * 2 - 1) * TIME.spotZ };
    return { pi, kind, ...wait, spot, anchor: { x: hero.x, z: hero.z }, t: 0, age: 0, rng: seeded(dayOf(g), pi, b.casts, 7), phase: null, fightHeld: 0, rest: false, pull: 0, endT: 0 };
  }
  /** รอปลากินหนึ่งรอบ : เวลารอ + ช่วงทุ่นกระตุกหลอก (ภาพล้วน) */
  function planWait(rng) {
    const wait = T(between(rng, TIME.wait));
    const span = wait - T(TIME.twitchHead) - T(TIME.twitchTail), n = Math.min(Math.floor(rng() * (TIME.twitchMax + 1)), Math.floor(span / T(TIME.twitchLen * 2)));
    const slot = n ? span / n : 0, twitches = [];
    for (let i = 0; i < n; i++) twitches.push(Math.floor(T(TIME.twitchHead) + i * slot + rng() * (slot - T(TIME.twitchLen))));
    return { wait, twitches };
  }
  function pickKind(pi, b) {
    const list = kindsAt(POOLS[pi].id, g.min);
    if (list.length < 2) return list[0] ?? null;
    let r = seeded(dayOf(g), pi, b.casts, 3)() * list.reduce((s, k) => s + FISH[k].weight, 0);
    for (const k of list) { r -= FISH[k].weight; if (r < 0) return k; }
    return list[list.length - 1];
  }
  /** → เหตุผลที่เหวี่ยงไม่ได้ : 'quiet' | 'quota' | 'time' | null (ได้) */
  function blockOf(pi, b) {
    if (quietT[pi] > 0) return 'quiet';
    if (b.caught[POOLS[pi].id] >= TIME.quota) return 'quota';
    return kindsAt(POOLS[pi].id, g.min).length ? null : 'time';
  }
  function cast(pi, b) {
    if (g.ride || blockOf(pi, b)) return false;
    b.casts++;
    run = planCast(b, pi, pickKind(pi, b));
    Object.assign(st, { mode: 'wait', pool: POOLS[pi].id, fish: null, reel: 0, strain: 0 }); Object.assign(st.bobber, { x: run.spot.x, z: run.spot.z, dip: 0 });
    queue.push({ type: 'cast' }, { type: 'splash', x: run.spot.x, z: run.spot.z, power: 0.6 });
    return true;
  }

  /* ---------- ตวัดและดึง ---------- */
  const twitching = () => run.twitches.some((s) => run.t >= s && run.t < s + T(TIME.twitchLen));
  function strike() {
    const def = FISH[run.kind];
    st.mode = 'reel'; st.reel = 0; st.fish = { kind: run.kind, x: st.bobber.x, z: st.bobber.z, fight: false };
    run.pull = Math.max(1, T(def.pull)); run.phase = { fight: false, left: T(between(run.rng, def.calm)) }; run.rest = false; run.fightHeld = 0;
    queue.push({ type: 'splash', x: st.bobber.x, z: st.bobber.z, power: 0.6 });
  }
  function land(b) {
    const def = FISH[run.kind], kind = run.kind, id = POOLS[run.pi].id;
    b.caught[id] += 1; b.taught = 1; add(g, FISH_ITEM, def.n);
    queue.push({ type: 'fish', kind, n: def.n }, gain(FISH_ITEM, def.n), { type: 'splash', x: st.fish.x, z: st.fish.z, power: 0.8 });
    st.mode = 'landed'; st.reel = 1; st.fish.fight = false; run.endT = T(TIME.landed);
  }
  /** ความยาวช่วงดิ้นรอบถัดไป (ปลาบางชนิดดิ้นยาวเกินเพดานบางครั้ง) */
  function fightLen(def) {
    return T(between(run.rng, def.longChance && run.rng() < def.longChance ? def.fightLong : def.fight));
  }
  function flipPhase(def) {
    const p = run.phase;
    p.fight = !p.fight; run.fightHeld = 0;
    p.left = Math.max(1, p.fight ? fightLen(def) : T(between(run.rng, def.calm)));
    if (p.fight) { run.rest = false; queue.push({ type: 'splash', x: st.fish.x, z: st.fish.z, power: 0.5 }); }
  }
  /** ช่วงสงบ : กดค้าง = ดึงเข้า (เร็วขึ้นถ้าเพิ่งพักคัน) · ปล่อย = ปลาถอยช้า ๆ */
  function calmTick() {
    if (held) st.reel = Math.min(1, st.reel + (run.rest ? TIME.restBoost : 1) / run.pull);
    else st.reel = Math.max(0, st.reel - TIME.retreat / RATE);
  }
  function reelTick(b) {
    const def = FISH[run.kind], p = run.phase;
    if (--p.left <= 0) flipPhase(def);
    st.fish.fight = p.fight;
    if (p.fight && held) run.fightHeld++;
    else if (p.fight) { run.fightHeld = 0; run.rest = true; }
    else calmTick();
    if (run.fightHeld > T(TIME.snap)) return miss(TEXT.snap);
    if (st.reel >= 1 - EPS) land(b);
  }

  /* ---------- ทุก tick ---------- */
  function drift(flow) {
    const f = flow ? flow(st.bobber.x, st.bobber.z) : null;
    if (!f) return;
    const b = st.bobber, s = run.spot, nx = b.x + (f.u ?? 0) * TIME.drift * TICK, nz = b.z + (f.v ?? 0) * TIME.drift * TICK, d = dist({ x: nx, z: nz }, s);
    const k = d > TIME.driftMax ? TIME.driftMax / d : 1;
    b.x = s.x + (nx - s.x) * k; b.z = s.z + (nz - s.z) * k;
  }
  function waitTick() {
    run.t++;
    if (run.twitches.includes(run.t)) queue.push({ type: 'splash', x: st.bobber.x, z: st.bobber.z, power: 0.2 });
    st.bobber.dip = twitching() ? 0.3 : 0;
    if (run.t < run.wait) return;
    st.mode = 'bite'; run.age = 0; st.bobber.dip = 1;
    queue.push({ type: 'bite' }, { type: 'splash', x: st.bobber.x, z: st.bobber.z, power: 1 });
  }
  /** ตวัดไม่ทัน : ทุ่นลอยขึ้น รอปลากินรอบใหม่เอง ไม่เสียโควตา ไม่ต้องเหวี่ยงใหม่ */
  function rewait() {
    Object.assign(run, planWait(run.rng), { t: 0, age: 0 });
    st.mode = 'wait'; st.bobber.dip = 0;
    queue.push({ type: 'splash', x: st.bobber.x, z: st.bobber.z, power: 0.2 });
  }
  function easeStrain() {
    const target = st.mode !== 'reel' ? 0 : held ? (st.fish.fight ? 1 : 0.35) : 0;
    smooth += (target - smooth) * Math.min(1, TIME.strainEase * TICK);
    st.strain = st.mode === 'reel' ? clamp(Math.max(smooth, run.fightHeld / T(TIME.snap)), 0, 1) : 0;
  }
  function tick(b, flow) {
    quietT.forEach((q, i) => { if (q > 0) quietT[i] = q - 1; });
    if (st.mode === 'wait') { drift(flow); waitTick(); }
    else if (st.mode === 'bite') { if (++run.age > T(TIME.bite)) rewait(); }
    else if (st.mode === 'reel') {
      reelTick(b);
      if (st.mode === 'reel') {
        const to = { x: hero.x, z: hero.z }; st.fish.x = mix(run.spot.x, to.x, st.reel * 0.85); st.fish.z = mix(run.spot.z, to.z, st.reel * 0.85);
        Object.assign(st.bobber, { x: st.fish.x, z: st.fish.z, dip: 0.6 });
      }
    } else if (st.mode === 'landed' && --run.endT <= 0) toIdle();
    easeStrain();
  }
  /** เดินหนี วิ่ง ขี่ เปิดแผง ออกนอกวัง = เก็บเบ็ด ไม่เสียอะไร */
  function leaving(ctx) {
    if (st.mode === 'idle') return false;
    return !!(ctx.moving || ctx.running || ctx.ride || ctx.panel || ctx.busy || g.ride) || dist(hero, run.anchor) > TIME.leave || poolAt(hero) !== run.pi;
  }

  /* ---------- สัญญาภายนอก ---------- */
  /** กดลง (เรียกเมื่อกดจริง ไม่ซ้ำตอนค้าง) · idle = เหวี่ยง · ทุ่นจม = ตวัด (กดค้างต่อ = ดึงทันที) · ที่เหลือ (รวมตอนทุ่นกระตุกหลอก) = ไม่มีผล */
  function down(heroAt) {
    if (held) return false;
    if (heroAt) hero = { x: heroAt.x, z: heroAt.z };
    const b = box(); held = true;
    if (st.mode === 'idle') { const pi = poolAt(hero); return pi >= 0 && cast(pi, b); }
    if (st.mode === 'bite') { strike(); return true; }
    return false;
  }
  const up = () => { held = false; };
  /** กดหลุดกลางทาง (pointercancel / blur) : ปล่อยปุ่ม ไม่เก็บเบ็ด */
  const cancel = () => { held = false; };

  function offer(heroAt) {
    const b = box(), pi = poolAt(heroAt);
    const first = !b.taught, hint = (m) => (first ? HINT_FIRST : HINT)[m] ?? null;
    const mk = (phase, label, hn, ok) => ({ kind: 'fish', fish: true, anim: null, phase, label, hint: hn, ok, held });
    if (st.mode === 'idle') {
      if (pi < 0 || g.ride) return null;
      const why = blockOf(pi, b);
      return why ? mk(why, LABEL[why], HINT_BLOCK[why], false) : mk('idle', LABEL.idle, hint('idle'), true);
    }
    if (st.mode === 'wait') return mk('wait', LABEL.wait, hint('wait'), false);
    if (st.mode === 'bite') return mk('bite', LABEL.bite, hint('bite'), true);
    if (st.mode === 'landed') return mk('landed', LABEL.landed, TEXT.got(FISH[run.kind].label, FISH[run.kind].n), false);
    return st.fish.fight ? mk('fight', LABEL.fight, hint('fight'), true) : mk('reel', LABEL.reel, hint('reel'), true);
  }

  /** ทุกเฟรม → เหตุการณ์ { splash cast bite fish gain say } · ctx = { moving, running, ride, panel } · flow(x,z) → { u, v } */
  function step(heroAt, dt, ctx = {}, flow = null) {
    if (heroAt) hero = { x: heroAt.x, z: heroAt.z };
    const b = box();
    if (leaving(ctx)) { const quiet = st.mode !== 'landed'; toIdle(); if (quiet) say1(TEXT.retract); }
    acc += Math.max(0, dt) * RATE;
    const total = Math.floor(acc + EPS); acc = Math.max(0, acc - total);
    for (let k = 0; k < Math.min(total, TIME.maxTicks); k++) tick(b, flow);
    shoals.forEach((s, i) => { s.left = TIME.quota - b.caught[s.pool]; s.quiet = quietT[i] / RATE; });
    return queue.splice(0);
  }
  /** ตัวนับ tick ของรอบปัจจุบัน (ให้เทสและ HUD) */
  const timers = () => (run ? { t: run.t, wait: run.wait, twitches: [...run.twitches], age: run.age, rest: run.rest, fightHeld: run.fightHeld, kind: run.kind } : null);

  box();
  return { state: st, shoals, offer, down, up, cancel, step, timers };
}
