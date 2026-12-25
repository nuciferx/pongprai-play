// throwRules.js — กติกาปาหิน : หินออกจากกระเป๋า → บิน → ตกบนพื้น เก็บคืนได้ · จุดตกกระจายรอบจุดเล็งตามระยะ ความนิ่ง และเป้า · ล้มได้เฉพาะกระต่าย · ตรรกะล้วน
// เซฟที่ g.sites.hunting.thrown = { n (ปามาแล้วกี่ครั้ง · เลขตั้งต้นสุ่ม), fly: { start, L, ticks, id } | null, ground: [{ id, x, z }] } · ยังไม่เคยปา = ไม่มีช่องนี้
// จำนวนหินรวม = กระเป๋า + ที่บินอยู่ + บนพื้น ไม่เปลี่ยน · จะตกน้ำ = กระดอนกลับฝั่งเรา (trace ใน huntingAim.js หยุดก่อนถึงน้ำ ลำต้น และขอบทุ่ง)
import { rng } from '../animalWander.js';
import { add, gain, has } from '../bag.js';
import { SPEAR } from '../configHuntPlay.js';
import { rangeAt, struckAt, trace } from '../huntingAim.js';
import { createDraw } from '../huntingDraw.js';
import { eligible, flightView } from '../huntingSpear.js';
import { THROW, THROW_ID, THROW_KIND, THROW_PREY, THROW_TEXT, THROW_WORK } from './configThrow.js';

const TAU = Math.PI * 2, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const isPoint = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z), whole = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

/* ---------- เซฟ ---------- */
/** อ่านเซฟแล้วซ่อมค่าเพี้ยน : หินที่พิกัดเสียย้ายไปจุดเริ่มของทุ่ง ไม่หาย · บินค้างที่ข้อมูลไม่ครบ = ตกพื้นที่จุดเริ่ม */
export function openThrown(box, S) {
  const raw = box.thrown;
  if (!raw || typeof raw !== 'object') { delete box.thrown; return; }
  const ground = Array.isArray(raw.ground) ? raw.ground : [], f = raw.fly, home = { x: S.start.x, z: S.start.z };
  const fly = f && isPoint(f.L) && isPoint(f.start) && Number.isFinite(f.start.y) ? { ...f, ticks: Math.min(whole(f.ticks), SPEAR.flight - 1) } : null;
  const list = f && !fly ? [...ground, home] : ground;
  box.thrown = { n: whole(raw.n), fly, ground: list.map((p, i) => ({ id: i, ...(isPoint(p) ? { x: p.x, z: p.z } : home) })) };
}
const NONE = Object.freeze([]);
export const thrownOn = (box) => box?.thrown?.ground ?? NONE;

/* ---------- ความแม่น ---------- */
/** รัศมีวงที่หินอาจตก · away = ระยะถึงจุดเล็ง · k = ง้างได้กี่ส่วน · moving = เรากำลังเดิน · speed = ความเร็วของเป้า */
export function spreadOf({ away, k = 1, moving = false, speed = 0 }) {
  const base = THROW.spread + THROW.far * Math.max(0, away - THROW.near);
  return Math.min(THROW.most, base * (1 + THROW.hasty * (1 - k)) * (moving ? 1 + THROW.walk : 1) * (1 + THROW.run * Math.min(1, speed / THROW.pace)));
}
/** จุดตกจริงของการปาครั้งที่ n : สุ่มสม่ำเสมอในวง ทวนซ้ำได้จากวัน เวลา และลำดับครั้งในเซฟ */
function scatter(g, n, to, spread) {
  const roll = rng((Math.imul(g.day, 73856093) ^ Math.imul(n, 19349663) ^ Math.imul(Math.floor(g.min), 83492791)) >>> 0), a = roll() * TAU, r = Math.sqrt(roll()) * spread;
  return { x: to.x + Math.sin(a) * r, z: to.z + Math.cos(a) * r };
}

/* ---------- ปา ---------- */
/**
 * มือที่ปาหิน : หน้าตาเดียวกับหอก (createSpear) { down aim up cancel tick view drawing } · env = { g, S, box, hero(), moving(), animal(id), animals(), strike(a), noise(L, except), thrown() }
 * view เพิ่ม spread = รัศมีวงที่หินอาจตกถ้าปล่อยตอนนี้
 */
export function createThrow(env) {
  const { g, S, box } = env, flying = () => box.thrown?.fly ?? null, prey = () => env.animals().filter((a) => a?.kind === THROW_PREY);
  const arm = createDraw({
    g, S, hero: env.hero, animal: env.animal, animals: prey, hitFor: () => THROW.hit, range: (ticks) => Math.min(THROW.range, rangeAt(ticks)),
    ready: () => !flying() && has(g, THROW_ID) > 0, ok: (id) => env.animal(id)?.kind === THROW_PREY && eligible(S, env.animal(id), env.hero()),
  });
  const spreadAt = (hero, land, k, id) => spreadOf({ away: dist(hero, land), k, moving: env.moving(), speed: env.animal(id)?.speed });

  function up(hero) {
    const to = arm.release(hero);
    if (!to || !has(g, THROW_ID)) return [];
    const bin = box.thrown ??= { n: 0, fly: null, ground: [] }, spot = scatter(g, ++bin.n, to, spreadAt(hero, to, to.k, to.id)), L = trace(S, hero, spot);
    add(g, THROW_ID, -1);
    bin.fly = { id: to.id, ticks: 0, L: { x: L.x, z: L.z }, start: { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z } };
    env.thrown();
    return [{ type: 'throw', weapon: THROW_ID }, gain(THROW_ID, -1)];
  }
  /** ถึงพื้น : โดนกระต่าย = ล้ม · โดนตัวอื่นหรือพลาด = ตัวที่ได้ยินเสียงหนี · หินอยู่ตรงที่ตก */
  function land({ L }) {
    const a = struckAt(env.animals(), L, () => THROW.hit), hit = a?.kind === THROW_PREY, ground = box.thrown.ground;
    box.thrown.fly = null; ground.push({ id: 1 + Math.max(-1, ...ground.map((p) => p.id)), x: L.x, z: L.z });
    const res = hit ? env.strike(a) : null;
    env.noise(L, res?.killed ? a.id : null);
    return [{ type: 'stone-land', x: L.x, z: L.z, hit, killed: !!res?.killed }, ...(res?.ev ?? []), { type: 'things' }];
  }
  function tick() {
    arm.tick();
    const f = flying();
    return f && ++f.ticks >= SPEAR.flight ? land(f) : [];
  }
  function view(hero) {
    const at = { x: hero.x, y: S.footY(hero.x, hero.z) + SPEAR.hand, z: hero.z }, f = flying();
    if (f) return { ...flightView(S, f), hit: THROW.hit };
    if (!arm.current()) return { state: has(g, THROW_ID) ? 'ready' : 'none', draw: 0, id: null, at, dir: { x: 0, y: 0, z: 1 }, land: null, hit: THROW.hit };
    const d = arm.view(at, hero);
    return { ...d, spread: d.land ? spreadAt(hero, d.land, d.draw, d.lock) : 0 };
  }
  return { down: arm.down, aim: arm.aim, cancel: arm.cancel, up, tick, view, drawing: arm.current, flying };
}

/* ---------- เก็บคืน ---------- */
export const thrownOffer = (g, box, id) => (thrownOn(box).some((p) => p.id === id) ? { label: THROW_TEXT.pick, tool: null, anim: THROW_WORK.anim, ms: THROW_WORK.ms } : null);
export function pickThrown(g, box, id) {
  const list = thrownOn(box), i = list.findIndex((p) => p.id === id);
  if (i < 0) return [];
  list.splice(i, 1); add(g, THROW_ID, 1);
  return [{ type: THROW_KIND, i: id }, gain(THROW_ID, 1)];
}
