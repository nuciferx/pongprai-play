// rules.js — กติกาที่ดิน : สถานะ สิ่งที่ทำได้ตรงหน้า ผลของการทำ วันคืน เป้าหมาย เซฟ · ไม่รู้จักภาพและ DOM
import { CROP, ITEM, PLACE, RULE } from './config.js';

const SOIL = Object.freeze({ wild: 0, bare: 1, tilled: 2, planted: 3 });
export { SOIL };
const GATE_HITS = 4, LOG_HITS = 2, LOOT = Object.freeze({ log: 2, rock: 1, gate: 1 });

export function newGame(P) {
  return {
    v: 1, day: 1, min: RULE.dawn, bag: {}, can: null, key: false, saw: false, car: false, shed: false, house: false, pump: 0, gate: GATE_HITS, seed: 'bean', done: false, where: 'home', wild: null,
    weeds: P.weeds.map(() => 1), rocks: P.rocks.map(() => 1), logs: P.logs.map(() => LOG_HITS), bed: P.bed.map(() => ({ s: SOIL.wild, crop: null, stage: 0, wet: false })), fruit: P.trees.map(() => 1),
    count: { planted: 0, picked: 0, watered: 0 },
  };
}
export const has = (g, id) => g.bag[id] ?? 0;
export const add = (g, id, n) => { g.bag[id] = has(g, id) + n; };
export const gain = (id, n) => ({ type: 'gain', id, n });
export const say = (text) => ({ type: 'say', text });
const clock = (g) => g.min >= 1080;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- สิ่งที่ทำได้ ----------  offer = { kind, i?, label, anim, tool, ms, at, stop? (เหตุที่ยังทำไม่ได้) } */
const OFFER = {
  weed: (g, i) => g.weeds[i] && { label: 'ถางหญ้า', anim: 'reap', tool: 'tool_sickle', ms: 520 },
  rock: (g, i) => g.rocks[i] && { label: 'งัดหิน', anim: 'hammer', tool: 'tool_crowbar', ms: 1100, stop: !g.shed && 'หินหนักเกินไป ต้องมีชะแลงจากโรงเก็บของ' },
  log: (g, i) => g.logs[i] && { label: 'ผ่าท่อนไม้', anim: 'chop', tool: 'tool_sledge', ms: 900 },
  fruit: (g, i) => g.fruit[i] && { label: 'เก็บส้ม', anim: 'reach', tool: null, ms: 1300 },
  car: (g) => !g.car && { label: 'ค้นรถเก่า', anim: 'gather', tool: null, ms: 1600 },
  shed: (g) => !g.shed && { label: 'เปิดโรงเก็บของ', anim: 'pick', tool: null, ms: 1100, stop: !g.key && 'ประตูล็อกอยู่ กุญแจน่าจะอยู่แถวรถเก่า' },
  pump: (g) => [
    { label: 'ตรวจเครื่องสูบน้ำ', anim: 'craft', tool: null, ms: 1800 },
    { label: 'ซ่อมเครื่องสูบน้ำ', anim: 'hammer', tool: 'tool_hammer', ms: RULE.pumpFix, stop: !has(g, 'piston') && 'ขาดลูกสูบ 1 ชิ้น ต้องออกไปหาที่สถานีร้างในป่า' },
    g.can !== null && g.can < RULE.canFull && { label: `สูบน้ำใส่บัว ${g.can}/${RULE.canFull}`, anim: 'pour', tool: 'tool_watering_can', ms: 700 },
  ][g.pump],
  pond: (g) => g.can !== null && g.can < RULE.canFull && { label: `ตักน้ำ ${g.can}/${RULE.canFull}`, anim: 'gather', tool: 'tool_watering_can', ms: 900 },
  gate: (g) => (g.gate > 0 ? { label: 'เลื่อยไม้ที่ขวางทาง', anim: 'chop', tool: 'tool_sledge', ms: 950, stop: !g.shed && 'ต้นไม้ใหญ่ขวางอยู่ ต้องมีเลื่อยจากโรงเก็บของ' } : { label: 'เดินเข้าป่า', anim: null, ms: 0 }),
  house: (g) => {
    const w = has(g, 'wood'), s = has(g, 'stone'), bed = { kind: 'sleep', label: clock(g) ? 'เข้านอน' : 'นอนถึงเช้า', anim: null, ms: 0 };
    if (g.house) return bed;
    const ok = w >= RULE.houseWood && s >= RULE.houseStone;
    return { label: 'ซ่อมบ้าน', anim: 'hammer', tool: 'tool_hammer', ms: 2600, stop: !ok && `ต้องมีไม้ ${Math.min(w, RULE.houseWood)}/${RULE.houseWood} หิน ${Math.min(s, RULE.houseStone)}/${RULE.houseStone}`, alt: bed };
  },
  bed: (g, i) => {
    const b = g.bed[i], seed = CROP[g.seed].seed, other = g.seed === 'bean' ? 'tuber' : 'bean';
    if (b.s === SOIL.wild) return { label: 'ถางหญ้า', anim: 'reap', tool: 'tool_sickle', ms: 520 };
    if (b.s === SOIL.bare) return { label: 'พรวนดิน', anim: 'hoe', tool: 'tool_hoe', ms: 850 };
    if (b.s === SOIL.tilled) {
      if (!has(g, seed)) return has(g, CROP[other].seed) ? { label: 'ปลูก' + ITEM[other], swap: true, ms: 0 } : { label: 'ปลูกผัก', stop: g.shed ? 'เมล็ดหมดแล้ว เก็บผักแล้วจะได้เมล็ดเพิ่ม' : 'ยังไม่มีเมล็ด ลองหาในโรงเก็บของ' };
      return { label: `ปลูก${ITEM[g.seed]} ×${has(g, seed)}`, anim: 'transplant', tool: null, ms: 650, alt: has(g, CROP[other].seed) ? { kind: 'swap', label: 'เปลี่ยนเป็น' + ITEM[other], ms: 0 } : null };
    }
    if (b.stage >= RULE.ripe) return { label: 'เก็บ' + ITEM[b.crop], anim: 'pull', tool: null, ms: 750 };
    if (!b.wet) return { label: g.can ? `รดน้ำ ${g.can}/${RULE.canFull}` : 'รดน้ำ', anim: 'pour', tool: 'tool_watering_can', ms: 650, stop: !g.can && (g.can === null ? 'ยังไม่มีบัวรดน้ำ' : 'น้ำหมด ไปตักที่บ่อน้ำ') };
    return null;
  },
};

/** ของทุกชิ้นที่แตะได้ : ตำแหน่ง + รัศมีตัวมัน */
export function listThings(P) {
  const H = PLACE.house, S = PLACE.shed, many = (kind, list, r) => list.map((p, i) => ({ kind, i, x: p.x, z: p.z, r }));
  return [
    ...many('weed', P.weeds, 0), ...many('rock', P.rocks, 0.45), ...many('log', P.logs, 0.5), ...many('fruit', P.trees, 0.35), ...many('bed', P.bed.map((c) => P.center[c]), 0),
    { kind: 'car', ...PLACE.car, r: 0.9 }, { kind: 'shed', x: S.x + S.d / 2, z: S.z, r: 0.5 }, { kind: 'pump', ...PLACE.pump, r: 0.5 }, { kind: 'pond', ...PLACE.pond, r: PLACE.pond.r - 0.35 },
    { kind: 'gate', ...PLACE.gate, r: 0.9 }, { kind: 'house', x: H.x, z: H.z + H.d / 2, r: 0.6 },
  ];
}
/** น้ำหนักเลือก : ของชิ้นใหญ่ชนะหญ้าที่อยู่ใกล้พอกัน */
const PREFER = Object.freeze({ weed: 0.35, bed: 0.1, pond: 0.25 });
/** สิ่งที่จะทำเมื่อกดปุ่ม ณ จุด p หันไป yaw · null = ไม่มีอะไรตรงหน้า */
export function offerAt(g, things, p, yaw, table = OFFER) {
  const front = { x: p.x + Math.sin(yaw) * 0.55, z: p.z + Math.cos(yaw) * 0.55 };
  let best = null, score = Infinity;
  for (const t of things) {
    const d = Math.min(gap(front, t), gap(p, t)) - t.r;
    if (d > (t.kind === 'weed' || t.kind === 'bed' ? RULE.cutReach : RULE.reach)) continue;
    const o = table[t.kind](g, t.i), s = Math.max(0, gap(front, t) - t.r) + (PREFER[t.kind] ?? 0) + (o?.stop ? 0.3 : 0);
    if (o && s < score) { score = s; best = { kind: t.kind, i: t.i, at: t, ...o }; }
  }
  return best;
}

/* ---------- ผลของการทำ ---------- */
function cut(g, P, at) {
  const out = [], close = (q) => gap(q, at) < RULE.cutReach;
  let n = 0;
  P.weeds.forEach((w, i) => { if (g.weeds[i] && close(w)) { g.weeds[i] = 0; n++; out.push({ type: 'cut', weed: i }); } });
  P.bed.forEach((c, i) => { if (g.bed[i].s === SOIL.wild && close(P.center[c])) { g.bed[i].s = SOIL.bare; n++; out.push({ type: 'cut', bed: i }); } });
  add(g, 'fiber', n);
  return [...out, gain('fiber', n)];
}
function chip(g, list, i, id, n, event) {
  list[i] -= 1; add(g, id, n);
  return [{ type: event, i, left: list[i] }, gain(id, n)];
}
const DO = {
  weed: (g, P, o) => cut(g, P, o.at),
  rock: (g, P, o) => chip(g, g.rocks, o.i, 'stone', LOOT.rock, 'rock'),
  log: (g, P, o) => chip(g, g.logs, o.i, 'wood', LOOT.log, 'log'),
  fruit(g, P, o) { g.fruit[o.i] = 0; add(g, 'orange', 3); return [{ type: 'fruit', i: o.i }, gain('orange', 3)]; },
  car(g) { g.car = true; g.key = true; return [{ type: 'car' }, say('เจอกุญแจสนิมเขรอะใต้เบาะ น่าจะเป็นของโรงเก็บของ')]; },
  shed(g) {
    g.shed = true; g.can = 0; add(g, 'beanSeed', 8); add(g, 'tuberSeed', 6);
    return [{ type: 'shed' }, gain('beanSeed', 8), gain('tuberSeed', 6), say('ได้บัวรดน้ำ ชะแลง เลื่อย และเมล็ดพันธุ์เก่า')];
  },
  pump(g) {
    if (g.pump === 2) { g.can = RULE.canFull; return [{ type: 'water' }]; }
    if (g.pump === 1) { add(g, 'piston', -1); g.pump = 2; g.done = true; flood(g); return [{ type: 'fixed' }, { type: 'soil' }, say('น้ำไหลลงร่องเข้าแปลงแล้ว ผักจะได้น้ำเองทุกเช้า')]; }
    g.pump = 1; return [{ type: 'pump' }, say('ตัวเครื่องยังดี แต่ลูกสูบหายไป มีรอยขีดบอกทางไปสถานีร้างในป่า')];
  },
  pond(g) { g.can = RULE.canFull; return [{ type: 'water' }, { type: 'can' }]; },
  gate(g) {
    if (g.gate <= 0) { g.where = 'forest'; return [{ type: 'travel', to: 'forest' }]; }
    g.gate -= 1; add(g, 'wood', LOOT.gate);
    return [{ type: 'gate', left: g.gate }, gain('wood', LOOT.gate), ...(g.gate ? [] : [say('ทางเปิดแล้ว เดินออกไปดูได้เลย')])];
  },
  house(g) { add(g, 'wood', -RULE.houseWood); add(g, 'stone', -RULE.houseStone); g.house = true; return [{ type: 'house' }, say('บ้านไม่รั่วแล้ว คืนนี้ไฟหน้าต่างจะติด')]; },
  sleep: (g) => sleep(g),
  swap(g) { g.seed = g.seed === 'bean' ? 'tuber' : 'bean'; return [{ type: 'swap' }]; },
  bed(g, P, o) {
    const b = g.bed[o.i], soil = { type: 'soil', i: o.i };
    if (o.swap) return DO.swap(g);
    if (b.s === SOIL.wild) return cut(g, P, o.at);
    if (b.s === SOIL.bare) { b.s = SOIL.tilled; return [soil]; }
    if (b.s === SOIL.tilled) { add(g, CROP[g.seed].seed, -1); Object.assign(b, { s: SOIL.planted, crop: g.seed, stage: 0, wet: false }); g.count.planted++; return [soil]; }
    if (b.stage >= RULE.ripe) {
      const c = CROP[b.crop], id = b.crop; add(g, id, c.yield); add(g, c.seed, 1); g.count.picked++;
      Object.assign(b, { s: SOIL.tilled, crop: null, stage: 0, wet: false });
      return [soil, gain(id, c.yield), gain(c.seed, 1)];
    }
    b.wet = true; g.can -= 1; g.count.watered++;
    return [soil, { type: 'water' }];
  },
};
/** ลงมือทำ offer → เหตุการณ์ให้ภาพและเสียงเล่นตาม · offer ที่ยังทำไม่ได้คืนเหตุผล */
export function act(g, P, offer) {
  if (offer.stop) return [say(offer.stop)];
  return DO[offer.kind](g, P, offer);
}
function sleep(g) {
  g.day += 1; g.min = RULE.dawn;
  for (const b of g.bed) { if (b.s === SOIL.planted && b.wet) b.stage = Math.min(RULE.ripe, b.stage + RULE.growPerNight); b.wet = false; }
  if (g.day % 2) g.fruit = g.fruit.map(() => 1);
  if (g.pump > 1) flood(g);
  return [{ type: 'dawn' }];
}
/** ร่องน้ำจากเครื่องสูบรดผักที่ปลูกไว้ทุกแปลง */
function flood(g) { for (const b of g.bed) if (b.s === SOIL.planted) b.wet = true; }
/** เวลาเดินไปจนดึก แล้วหยุดรอให้เข้านอน */
export function tick(g, dt) { g.min = Math.min(RULE.late, g.min + dt * RULE.dayMinPerSec); }

/* ---------- เป้าหมายและความฟื้นตัว ---------- */
const cleared = (g) => g.weeds.filter((w) => !w).length + g.bed.filter((b) => b.s !== SOIL.wild).length;
const goal = (id, text, now, max) => ({ id, text, now: Math.min(now, max), max });
export function goals(g) {
  return [
    goal('weeds', 'ถางหญ้ารอบบ้าน', cleared(g), RULE.weedsGoal),
    goal('car', 'ค้นรถเก่าใกล้ทางออก', +g.car, 1),
    goal('shed', 'เปิดโรงเก็บของข้างบ้าน', +g.shed, 1),
    goal('plant', 'ปลูกผักในแปลง', g.count.planted, RULE.plantGoal),
    goal('water', 'ตักน้ำจากบ่อมารดผัก', g.count.watered, RULE.plantGoal),
    goal('house', `ซ่อมบ้าน (ไม้ ${RULE.houseWood} หิน ${RULE.houseStone})`, +g.house, 1),
    goal('pump', 'ดูเครื่องสูบน้ำหลังบ้าน', +(g.pump > 0), 1),
    goal('gate', 'เลื่อยไม้ที่ขวางประตู', GATE_HITS - g.gate, GATE_HITS),
    goal('forest', 'หาลูกสูบที่สถานีร้างในป่า', +(has(g, 'piston') > 0 || g.pump > 1), 1),
    goal('fix', 'กลับบ้านไปซ่อมเครื่องสูบน้ำ', +(g.pump > 1), 1),
  ];
}
/** เป้าหมายแรกที่ยังไม่เสร็จ */
export const nextGoal = (g) => goals(g).find((q) => q.now < q.max) ?? null;
/** จุดบนที่ดินของเป้าหมาย (ไว้ชี้ทาง) */
export const GOAL_AT = Object.freeze({ car: PLACE.car, shed: PLACE.shed, plant: PLACE.bed, water: PLACE.pond, house: PLACE.house, pump: PLACE.pump, gate: PLACE.gate, forest: PLACE.gate, fix: PLACE.pump });
/** ที่ดินฟื้นแล้วกี่ส่วนร้อย */
export function revived(g) {
  const part = (list, f) => list.filter(f).length / list.length;
  return Math.round(100 * (0.4 * part(g.weeds, (w) => !w) + 0.12 * part([...g.rocks, ...g.logs], (n) => !n) + 0.18 * part(g.bed, (b) => b.s >= SOIL.tilled) + 0.15 * g.house + 0.05 * g.shed + 0.025 * (g.pump > 0) + 0.025 * (g.pump > 1) + 0.05 * (g.gate <= 0)));
}

/* ---------- เซฟ ---------- */
export const pack = (g, hero, camYaw = 0) => JSON.stringify({ g, hero, camYaw });
/** อ่านเซฟ · ผังคนละขนาดหรือข้อมูลเสีย = null */
export function unpack(text, P) {
  try {
    const { g, hero, camYaw } = JSON.parse(text);
    g.where ??= 'home'; g.wild ??= null;
    const fits = g.v === 1 && g.weeds.length === P.weeds.length && g.bed.length === P.bed.length && g.rocks.length === P.rocks.length && g.logs.length === P.logs.length;
    return fits && Number.isFinite(hero?.x) && Number.isFinite(hero?.z) ? { g, hero, camYaw } : null;
  } catch { return null; }
}
