// rules.js — กติกาที่ดิน : สถานะ สิ่งที่ทำได้ตรงหน้า ผลของการทำ วันคืน เป้าหมาย เซฟ · ไม่รู้จักภาพและ DOM
import { BODY_SAY, CROP, ITEM, PLACE, RULE } from './config.js';
import { SOIL, add, gain, has, say, stock, take } from './bag.js';
import { cutPlot, newBed, refitBed, tillPlot } from './beds.js';
import { fillStore, newStore, openStore, storeOffer } from './storage.js';
import { fillBeasts, newBeasts } from './beasts.js';
import { exhausted, expireDrops, fillVitals, newVitals, restNight } from './vitals.js';
import { fillBoard, newBoard } from './boardRules.js';
import { GRILL } from './configHunting.js';
import { MODE, SAVE_FAIL, SAVE_VERSION } from './ch1/configSave.js';
import { isChapter } from './ch1/mode.js';
import { fitList, migrate, versionFail } from './ch1/migrate.js';
import { grantShedTools, withMode } from './ch1/state.js';
import { MACHINE_IDS, carAct, carOffer, craft, dawnMachines, fillMachines, lateOf, machineAct, machineOffer, newMachines } from './machines.js';

export { SOIL };
const GATE_HITS = 4, LOG_HITS = 2, LOOT = Object.freeze({ log: 2, rock: 1, gate: 1 });

/** mode = MODE.classic (เกมเดิม) | MODE.chapter (บทที่ 1 เริ่มที่ตลาด ยังไม่มีบ้าน) */
export function newGame(P, { mode = MODE.classic } = {}) {
  return withMode({
    v: SAVE_VERSION, day: 1, min: RULE.dawn, bag: {}, can: null, key: false, saw: false, car: false, shed: false, house: false, pump: 0, strip: false, mach: newMachines(), sites: {}, board: newBoard(), gate: GATE_HITS, seed: 'bean', done: false, where: 'home', wild: null,
    weeds: P.weeds.map(() => 1), rocks: P.rocks.map(() => 1), logs: P.logs.map(() => LOG_HITS), bed: newBed(P), fruit: P.trees.map(() => 1),
    count: { planted: 0, picked: 0, watered: 0 }, vit: newVitals(), drops: [], store: newStore(), beasts: newBeasts(), ride: null,
  }, mode);
}
export { add, gain, has, say };
const clock = (g) => g.min >= 1080;
const bedOffer = (g) => ({ kind: 'sleep', label: clock(g) ? 'เข้านอน' : 'นอนถึงเช้า', anim: null, ms: 0 });
/** เนื้อหรือปลาในกระเป๋าที่จะย่าง */
const grillable = (g) => Object.keys(GRILL.from).find((id) => has(g, id));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- สิ่งที่ทำได้ ----------  offer = { kind, i?, label, anim, tool, ms, at, stop? (เหตุที่ยังทำไม่ได้) } */
const OFFER = {
  weed: (g, i) => g.weeds[i] && { label: 'ถางหญ้า', anim: 'reap', tool: 'tool_sickle', ms: 520 },
  rock: (g, i) => g.rocks[i] && { label: 'งัดหิน', anim: 'hammer', tool: 'tool_crowbar', ms: 1100, stop: !g.shed && 'หินหนักเกินไป ต้องมีชะแลงจากโรงเก็บของ' },
  log: (g, i) => g.logs[i] && { label: 'ผ่าท่อนไม้', anim: 'chop', tool: 'tool_sledge', ms: 900 },
  fruit: (g, i) => g.fruit[i] && { label: 'เก็บส้ม', anim: 'reach', tool: null, ms: 1300 },
  car: (g) => carOffer(g),
  shed: (g) => (g.shed ? { kind: 'bench', label: 'โต๊ะช่าง', anim: null, ms: 0 } : { label: 'เปิดโรงเก็บของ', anim: 'pick', tool: null, ms: 1100, stop: !g.key && 'ประตูล็อกอยู่ กุญแจน่าจะอยู่แถวรถเก่า' }),
  ...Object.fromEntries(MACHINE_IDS.map((id) => [id, (g) => machineOffer(g, id)])),
  pond: (g) => g.can !== null && g.can < RULE.canFull && { label: `ตักน้ำ ${g.can}/${RULE.canFull}`, anim: 'gather', tool: 'tool_watering_can', ms: 900 },
  gate: (g) => (g.gate > 0 ? { label: 'เลื่อยไม้ที่ขวางทาง', anim: 'chop', tool: 'tool_sledge', ms: 950, stop: !g.shed && 'ต้นไม้ใหญ่ขวางอยู่ ต้องมีเลื่อยจากโรงเก็บของ' } : { kind: 'go', label: 'ออกเดินทาง', anim: null, ms: 0 }),
  store: (g, i) => storeOffer(g, i),
  grill: (g) => (grillable(g) ? { label: GRILL.from[grillable(g)].label, anim: GRILL.anim, tool: null, ms: GRILL.ms, stop: !has(g, GRILL.herb) && GRILL.need } : null),   // ใช้ของในกระเป๋าเท่านั้น
  sleep: (g) => (g.house ? bedOffer(g) : { label: 'เตียง', anim: null, ms: 0, stop: 'หลังคายังรั่ว ซ่อมบ้านก่อนถึงจะนอนสบาย' }),
  house: (g) => {
    const w = stock(g, 'wood'), s = stock(g, 'stone'), bed = bedOffer(g);
    if (g.house) return bed;
    const ok = w >= RULE.houseWood && s >= RULE.houseStone;
    return { label: 'ซ่อมบ้าน', anim: 'hammer', tool: 'tool_hammer', ms: 2600, stop: !ok && `ต้องมีไม้ ${Math.min(w, RULE.houseWood)}/${RULE.houseWood} หิน ${Math.min(s, RULE.houseStone)}/${RULE.houseStone}`, alt: bed };
  },
  bed: (g, i) => {
    const b = g.bed[i], seed = CROP[g.seed].seed, other = g.seed === 'bean' ? 'tuber' : 'bean';
    if (b.s === SOIL.wild) return { label: 'ถางหญ้า', anim: 'reap', tool: 'tool_sickle', ms: 520 };
    if (b.s === SOIL.bare) return { label: 'พรวนดิน', anim: 'hoe2', tool: 'tool_hoe2', ms: 850 };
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
/** จุดแตะของเฟอร์นิเจอร์ (กรอบในโลกจาก walkIn.js) */
const spot = (kind, i, b) => ({ kind, i, x: b.x, z: b.z, r: Math.min(b.w, b.d) / 2 + 0.1 });
export function listThings(P, { home, shed }) {
  const door = home.mark.door[0], mid = (list) => ({ x: list.reduce((s, d) => s + d.x, 0) / list.length, z: list.reduce((s, d) => s + d.z, 0) / list.length }), entry = mid(shed.mark.door), out = shed.mark.door[0], bench = shed.mark.bench, many = (kind, list, r) => list.map((p, i) => ({ kind, i, x: p.x, z: p.z, r }));
  return [
    ...many('weed', P.weeds, 0), ...many('rock', P.rocks, 0.45), ...many('log', P.logs, 0.5), ...many('fruit', P.trees, 0.35), ...many('bed', P.bed, 0),
    { kind: 'car', ...PLACE.car, r: 0.9 }, { kind: 'shed', x: entry.x + out.nx * 0.3, z: entry.z + out.nz * 0.3, r: 0.4 }, { kind: 'shed', x: bench.x, z: bench.z, r: Math.max(bench.w, bench.d) / 2 }, { kind: 'pump', ...PLACE.pump, r: 0.5 }, { kind: 'pond', ...PLACE.pond, r: PLACE.pond.r - 0.35 },
    { kind: 'gate', ...PLACE.gate, r: 0.9 }, { kind: 'house', x: door.x + door.nx * 0.25, z: door.z + door.nz * 0.25, r: 0.4 }, { kind: 'sleep', x: home.mark.bed.x, z: home.mark.bed.z, r: Math.max(home.mark.bed.w, home.mark.bed.d) / 2 },
    spot('store', 0, shed.mark.shelf), spot('store', 1, home.mark.pantry), { kind: 'grill', ...PLACE.fire, r: GRILL.r },
  ];
}
/** น้ำหนักเลือก : ของชิ้นใหญ่ชนะหญ้าที่อยู่ใกล้พอกัน · ของที่เก็บได้ชนะเครื่องจักรและของที่แค่ดูได้ */
const PREFER = Object.freeze({ weed: 0.35, bed: 0.1, pond: 0.25, machine: 0.45, look: 0.45, mowGrass: 0.5 });
/** งานหนักที่แรงไม่พอ → ใส่เหตุ "เหนื่อย" ก่อนให้คะแนน เพื่อให้งานเบาที่อยู่ใกล้กันชนะ */
const tiredOf = (g, o) => (o && !o.stop && o.anim && exhausted(g, o.anim) ? { ...o, stop: BODY_SAY.tired } : o);
/** สิ่งที่จะทำเมื่อกดปุ่ม ณ จุด p หันไป yaw · null = ไม่มีอะไรตรงหน้า */
export function offerAt(g, things, p, yaw, table = OFFER) {
  const front = { x: p.x + Math.sin(yaw) * 0.55, z: p.z + Math.cos(yaw) * 0.55 };
  let best = null, score = Infinity;
  for (const t of things) {
    const d = Math.min(gap(front, t), gap(p, t)) - t.r;
    if (d > (t.kind === 'weed' || t.kind === 'bed' ? RULE.cutReach : RULE.reach)) continue;
    const o = tiredOf(g, table[t.kind](g, t.i)), s = Math.max(0, gap(front, t) - t.r) + (PREFER[t.kind] ?? 0) + (o?.stop ? 0.3 : 0);
    if (o && s < score) { score = s; best = { kind: t.kind, i: t.i, at: t, ...o }; }
  }
  return best;
}

/* ---------- ผลของการทำ ---------- */
function cut(g, P, at) {
  const out = [], close = (q) => gap(q, at) < RULE.cutReach;
  let n = 0;
  P.weeds.forEach((w, i) => { if (g.weeds[i] && close(w)) { g.weeds[i] = 0; n++; out.push({ type: 'cut', weed: i }); } });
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
  car: (g) => carAct(g),
  shed(g) {
    g.shed = true; g.can = 0; grantShedTools(g); add(g, 'beanSeed', 8); add(g, 'tuberSeed', 6);
    return [{ type: 'shed' }, gain('beanSeed', 8), gain('tuberSeed', 6), say('ได้บัวรดน้ำ ชะแลง เลื่อย เมล็ดพันธุ์เก่า และมีโต๊ะช่างให้ทำอะไหล่')];
  },
  ...Object.fromEntries(MACHINE_IDS.map((id) => [id, (g, P, o) => machineAct(g, id, o)])),
  pond(g) { g.can = RULE.canFull; return [{ type: 'water' }, { type: 'can' }]; },
  bench: () => [{ type: 'bench' }],
  make: (g, P, o) => craft(g, o.recipe),
  store: (g, P, o) => openStore(o.i),
  /** ย่างที่กองไฟ : ตรวจของอีกครั้งตอนจบท่า ของไม่ครบไม่หักอะไร */
  grill(g) {
    const id = grillable(g);
    if (!id) return [];
    if (!has(g, GRILL.herb)) return [say(GRILL.need)];
    add(g, id, -1); add(g, GRILL.herb, -1); add(g, GRILL.get, 1);
    return [gain(GRILL.get, 1), say(GRILL.from[id].done)];
  },
  go: () => [{ type: 'go' }],
  travel(g, P, o) { g.where = o.to; return [{ type: 'travel', to: o.to }]; },
  gate(g) {
    g.gate -= 1; add(g, 'wood', LOOT.gate);
    return [{ type: 'gate', left: g.gate }, gain('wood', LOOT.gate), ...(g.gate ? [] : [say('ทางเปิดแล้ว เดินออกไปดูได้เลย')])];
  },
  house(g) { take(g, 'wood', RULE.houseWood); take(g, 'stone', RULE.houseStone); g.house = true; return [{ type: 'house' }, say('บ้านไม่รั่วแล้ว คืนนี้ไฟหน้าต่างจะติด')]; },
  sleep: (g) => sleep(g),
  swap(g) { g.seed = g.seed === 'bean' ? 'tuber' : 'bean'; return [{ type: 'swap' }]; },
  bed(g, P, o) {
    const b = g.bed[o.i], soil = { type: 'soil', plot: P.bed[o.i].plot };
    if (o.swap) return DO.swap(g);
    if (b.s === SOIL.wild) { const fiber = cutPlot(g, P, soil.plot); return [{ ...soil, cut: true }, gain('fiber', fiber)]; }
    if (b.s === SOIL.bare) { tillPlot(g, P, soil.plot); return [soil]; }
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
function sleep(g) { const out = passNight(g); restNight(g); return out; }
/** ข้ามคืน (นอน หรือเป็นลมจนเลยดึก) : พืชโต ส้มออกผล เครื่องตอนเช้า กองของเก่าเสีย */
export function passNight(g) {
  if (!isChapter(g)) g.day += 1; else { if (g.min >= RULE.dawn) g.day += 1; g.dawned = g.day; }   // บทที่ 1 : หลังเที่ยงคืนวันเลื่อนไปแล้ว
  g.min = RULE.dawn;
  return dawnEvents(g);
}
/** สิ่งที่เกิดทุกเช้า : เกมเดิมเรียกจาก passNight · บทที่ 1 เรียกจาก ch1/timeRules.js เมื่อเวลาผ่าน RULE.dawn */
export function dawnEvents(g) {
  for (const b of g.bed) { if (b.s === SOIL.planted && b.wet) b.stage = Math.min(RULE.ripe, b.stage + RULE.growPerNight); b.wet = false; }
  if (g.day % 2) g.fruit = g.fruit.map(() => 1);
  return [{ type: 'dawn' }, ...dawnMachines(g), ...expireDrops(g)];
}
/** เวลาเดินไปจนดึก แล้วหยุดรอให้เข้านอน */
export function tick(g, dt) { g.min = Math.min(lateOf(g), g.min + dt * RULE.dayMinPerSec); }

/* ---------- เป้าหมายและความฟื้นตัว ---------- */
/** หญ้าที่ถางแล้ว : หญ้ารกรอบบ้าน + ช่องปลูกที่ถางแล้ว 2 ช่องนับ 1 (ครบ 24 ช่อง = 12) */
const cleared = (g) => g.weeds.filter((w) => !w).length + Math.floor(g.bed.filter((b) => b.s !== SOIL.wild).length / 2);
const goal = (id, text, now, max) => ({ id, text, now: Math.min(now, max), max });
export function goals(g) {
  const on = (id) => +g.mach[id].on;
  return [
    goal('weeds', 'ถางหญ้ารอบบ้าน', cleared(g), RULE.weedsGoal),
    goal('car', 'ค้นรถเก่าใกล้ทางออก', +g.car, 1),
    goal('shed', 'เปิดโรงเก็บของข้างบ้าน', +g.shed, 1),
    goal('plant', 'ปลูกผักในแปลง', g.count.planted, RULE.plantGoal),
    goal('strip', 'ถอดอะไหล่จากรถเก่า', +g.strip, 1),
    goal('pump', 'ตรวจเครื่องสูบน้ำหลังบ้าน', +(g.pump > 0), 1),
    goal('gate', 'เลื่อยไม้ที่ขวางประตู', GATE_HITS - g.gate, GATE_HITS),
    goal('valve', 'ไปปั๊มน้ำมันเก่า หาวาล์ว', +(has(g, 'valve') > 0 || g.mach.pump.fit[2]), 1),
    goal('fix', 'ทำท่อน้ำ มือหมุน แล้วซ่อมเครื่องสูบน้ำ', on('pump'), 1),
    goal('mill', 'ซ่อมกังหันน้ำที่โรงสีริมน้ำ', on('mill'), 1),
    goal('power', 'ซ่อมเครื่องปั่นไฟที่ปั๊มน้ำมันเก่า', on('generator'), 1),
    goal('house', `ซ่อมบ้าน (ไม้ ${RULE.houseWood} หิน ${RULE.houseStone})`, +g.house, 1),
  ];
}
/** เป้าหมายแรกที่ยังไม่เสร็จ */
export const nextGoal = (g) => goals(g).find((q) => q.now < q.max) ?? null;
/** จุดบนที่ดินของเป้าหมาย (ไว้ชี้ทาง) */
export const GOAL_AT = Object.freeze({ car: PLACE.car, strip: PLACE.car, shed: PLACE.shed, valve: PLACE.gate, mill: PLACE.gate, power: PLACE.gate, plant: PLACE.bed, water: PLACE.pond, house: PLACE.house, pump: PLACE.pump, gate: PLACE.gate, fix: PLACE.pump });
/** ที่ดินฟื้นแล้วกี่ส่วนร้อย */
export function revived(g) {
  const part = (list, f) => list.filter(f).length / list.length;
  return Math.round(100 * (0.4 * part(g.weeds, (w) => !w) + 0.12 * part([...g.rocks, ...g.logs], (n) => !n) + 0.18 * part(g.bed, (b) => b.s >= SOIL.tilled) + 0.15 * g.house + 0.05 * g.shed + 0.025 * (g.pump > 0) + 0.025 * (g.pump > 1) + 0.05 * (g.gate <= 0)));
}

/* ---------- เซฟ ---------- */
export const pack = (g, hero, camYaw = 0) => JSON.stringify({ g, hero, camYaw });
/** รายการนับต่อจุดบนผัง : [ช่องในเซฟ, ค่าเมื่อยังไม่ถูกแตะ] */
const SPOTS = Object.freeze([['rocks', 1], ['logs', LOG_HITS], ['fruit', 1]]);
/** ปรับให้ตรงผังปัจจุบันเฉพาะส่วนที่ไม่ตรง · คืนชื่อส่วนที่ซ่อม */
function fitPlot(g, P) {
  const fixed = refitBed(g, P) ? ['bed'] : [], size = { rocks: P.rocks.length, logs: P.logs.length, fruit: P.trees.length };
  if (g.weeds?.length !== P.weeds.length) { g.weeds = P.weeds.map(() => 1); fixed.push('weeds'); }   // ผังหญ้าเปลี่ยน (เช่นย้ายแปลง) → หญ้ากลับมารก
  for (const [key, blank] of SPOTS) if (g[key]?.length !== size[key]) { g[key] = fitList(g[key], size[key], blank); fixed.push(key); }
  return fixed;
}
/** เติมช่องที่เซฟไม่มี ให้ครบเท่าเกมใหม่ของโหมดเดียวกัน */
function fillGame(g, P) {
  g.where ??= 'home'; g.bag ??= {}; g.wild ??= null; g.sites ??= {}; g.dawned ??= g.day;
  const fixed = fitPlot(g, P);
  fillStore(g); fillVitals(g); fillMachines(g); fillBeasts(g); fillBoard(g);
  for (const [key, value] of Object.entries(newGame(P, { mode: g.mode }))) g[key] ??= value;
  if (g.mode === MODE.classic && g.shed) grantShedTools(g);
  return fixed;
}
/** จุดยืนเสีย → จุดเริ่มของแผนที่นั้น (g.enter = เปิดแผนที่แบบเพิ่งมาถึง) */
function heroOf(g, hero, fixed) {
  if (Number.isFinite(hero?.x) && Number.isFinite(hero?.z)) return hero;
  fixed.push('hero'); g.enter = g.where !== 'home';
  return { ...PLACE.start };
}
/** อ่านเซฟ → { saved: { g, hero, camYaw } | null, why: เหตุที่อ่านไม่ได้ (SAVE_FAIL) | null, from: รุ่นเดิม, fixed: [ส่วนที่ซ่อม] } */
export function readSave(text, P) {
  const fail = (why) => ({ saved: null, why, from: null, fixed: [] });
  if (!text) return fail(SAVE_FAIL.empty);
  try {
    const { g, hero, camYaw } = JSON.parse(text), from = g.v, why = versionFail(from);
    if (why) return fail(why);
    const fixed = fillGame(migrate(g), P);
    return { saved: { g, hero: heroOf(g, hero, fixed), camYaw }, why: null, from, fixed };
  } catch { return fail(SAVE_FAIL.broken); }
}
/** อ่านเซฟแบบสั้น · อ่านไม่ได้ = null */
export const unpack = (text, P) => readSave(text, P).saved;
