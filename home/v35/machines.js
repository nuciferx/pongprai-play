// machines.js — กติกาเครื่องจักร โต๊ะช่าง และรถเก่า : ตรวจ ใส่อะไหล่ทีละชิ้น ติดเครื่อง ใช้งาน ผลตอนเช้า · ไม่รู้จักภาพและ DOM
import { GATE_REWARD, ITEM, MACHINE, PART, RECIPE, RULE, STRIP, WORK } from './config.js';
import { SOIL, add, gain, has, say, stock, take } from './bag.js';
import { wellDawn, wellOffer, wellStart, wellUse } from './wellRules.js';

export const MACHINE_IDS = Object.freeze(Object.keys(MACHINE));
/** สถานะเครื่อง : seen = ตรวจแล้ว · fit[i] = ช่องที่ i ใส่แล้ว · on = เดินเครื่อง · runs = ติดเครื่องมาแล้วกี่ครั้ง · load = ของในเครื่อง */
export const newMachines = () => Object.fromEntries(MACHINE_IDS.map((id) => [id, { seen: false, fit: MACHINE[id].needs.map(() => false), on: false, runs: 0, load: 0 }]));
/** เซฟเก่าไม่มีเครื่องรุ่นใหม่ → เติมสถานะเริ่มต้นให้ครบ */
export function fillMachines(g) { g.mach = { ...newMachines(), ...g.mach }; }
/** มีไฟฟ้าแล้วหรือยัง (เครื่องปั่นไฟเดิน) */
export const powered = (g) => !!g.mach?.generator?.on;
/** ดึกสุดของวัน : มีไฟฟ้าทำงานได้ถึงเที่ยงคืน */
export const lateOf = (g) => (powered(g) ? WORK.late : RULE.late);

/** อะไหล่ที่ยังขาด (นับซ้ำ) เป็นข้อความ เช่น "ท่อน้ำ 2 ชิ้น วาล์ว" */
function missingText(id, s) {
  const left = {};
  MACHINE[id].needs.forEach((p, i) => { if (!s.fit[i]) left[p] = (left[p] ?? 0) + 1; });
  return Object.entries(left).map(([p, n]) => ITEM[p] + (n > 1 ? ` ${n} ชิ้น` : '')).join(' ');
}
const openSlots = (g, id) => MACHINE[id].needs.map((p, i) => ({ p, i })).filter(({ i }) => !g.mach[id].fit[i]);

/** อะไหล่ของเครื่องทีละช่อง : fit = ใส่แล้ว · have = มีในกระเป๋า · miss = ยังไม่มี (นับของซ้ำไม่เกินที่มี) */
export function partList(g, id) {
  const used = {};
  return MACHINE[id].needs.map((p, i) => {
    if (g.mach[id].fit[i]) return { id: p, state: 'fit' };
    used[p] = (used[p] ?? 0) + 1;
    return { id: p, state: has(g, p) >= used[p] ? 'have' : 'miss' };
  });
}
/** ปุ่มที่หน้าเครื่อง · parts = รายการอะไหล่ให้หน้าจอโชว์ (เมื่อตรวจแล้วและยังไม่เดิน) */
export function machineOffer(g, id) {
  const o = offerOf(g, id), s = g.mach[id];
  return o && s.seen && !s.on ? { ...o, parts: partList(g, id), title: MACHINE[id].name } : o;
}
function offerOf(g, id) {
  const M = MACHINE[id], s = g.mach[id];
  if (!s.seen) return { label: 'ตรวจ' + M.name, anim: 'craft', tool: null, ms: WORK.inspect };
  const open = openSlots(g, id), ready = open.find(({ p }) => has(g, p) > 0);
  if (ready) { const P = PART[ready.p]; return { label: `ใส่${ITEM[ready.p]}`, anim: P.anim, tool: P.tool, ms: WORK.fit, slot: ready.i }; }
  if (open.length) { const first = open[0].p; return { label: `ใส่${ITEM[first]}`, stop: `${ITEM[first]} : ${PART[first].from}` }; }
  if (!s.on) return { label: M.go ?? 'ติด' + M.name, anim: 'pull', tool: null, ms: WORK.start, start: true };
  return USE[id](g, s);
}
/** ปุ่มเมื่อเครื่องเดินแล้ว */
const USE = {
  pump: (g) => g.can !== null && g.can < RULE.canFull && { label: `สูบน้ำใส่บัว ${g.can}/${RULE.canFull}`, anim: 'pour', tool: 'tool_watering_can', ms: 700, use: true },
  mill(g, s) {
    const crop = ['tuber', 'bean'].find((c) => has(g, c) > 0), room = WORK.hopper - s.load;
    if (crop && room > 0) return { label: `เทผลผลิตลงโม่ ×${Math.min(room, has(g, 'tuber') + has(g, 'bean'))}`, anim: 'reach', tool: null, ms: 900, use: true };
    return { label: s.load ? `กำลังโม่ ${s.load} ส่วน` : 'โม่ว่างอยู่', stop: s.load ? 'พรุ่งนี้เช้าจะได้ห่อเสบียง' : 'เอามันหรือถั่วจากแปลงมาเทลงโม่' };
  },
  generator: () => ({ label: 'เครื่องปั่นไฟเดินอยู่', stop: 'บ้านมีไฟฟ้าแล้ว ทำงานได้ถึงเที่ยงคืน' }),
  gate_road: () => ({ label: 'ทางเกวียนไม้', stop: 'ทางเกวียนปูไม้แน่นแล้ว เดินผ่านสบาย' }),
  gate_rail: (g, s) => (s.load
    ? { label: 'เก็บถาดเพาะชำ', anim: 'gather', tool: null, ms: 1100, use: true }
    : { label: 'ถาดเพาะชำ', stop: 'วันนี้เก็บถาดเพาะไปแล้ว พรุ่งนี้เช้าค่อยแวะมาใหม่' }),
  market_well: wellOffer,
};

/** ลงมือที่เครื่อง → เหตุการณ์ */
export function machineAct(g, id, o) {
  const M = MACHINE[id], s = g.mach[id];
  if (!s.seen) { s.seen = true; syncPump(g); return [{ type: 'inspect', id }, say(`${M.name}ยังพอซ่อมได้ · ${M.note}`)]; }
  if (o.slot !== undefined) {
    const p = M.needs[o.slot]; add(g, p, -1); s.fit[o.slot] = true;
    const left = missingText(id, s);
    return [{ type: 'fit', id, slot: o.slot, part: p }, gain(p, -1), say(left ? `ใส่${ITEM[p]}แล้ว ยังขาด${left}` : `ครบแล้ว ลอง${M.go ?? 'ติด' + M.name}ดู`)];
  }
  if (o.start) { s.on = true; s.runs += 1; syncPump(g); return [{ type: 'start', id, first: s.runs === 1 }, ...START[id](g)]; }
  return USE_DO[id](g, s);
}
/** ใส่ของรางวัลเข้ากระเป๋า → เหตุการณ์ได้ของ */
const reward = (g, loot) => Object.entries(loot).map(([id, n]) => { add(g, id, n); return gain(id, n); });
const START = {
  gate_road: (g) => [...reward(g, GATE_REWARD.road), say('ปูไม้เสร็จแล้ว เจอห่อเสบียงตกค้างใต้หมอนไม้เก่าด้วย')],
  gate_rail: (g) => [...reward(g, GATE_REWARD.rail), say('น้ำไหลลงรางแล้ว ถาดเพาะข้างในเริ่มชุ่ม เก็บเมล็ดกับส้มติดมือกลับฟาร์มได้เลย')],
  market_well: wellStart,
  pump(g) { flood(g); return [{ type: 'soil' }, say('ปั๊มน้ำใช้ได้แล้ว ผักจะได้น้ำเองทุกเช้า')]; },
  mill: () => [say('ล้อพายเริ่มหมุนตามน้ำ หินโม่ครางเบา ๆ เทมันหรือถั่วลงไปได้เลย')],
  generator: () => [say('หลอดไฟติดแล้ว! บ้านมีไฟฟ้า ทำงานได้ถึงเที่ยงคืน')],
};
const USE_DO = {
  pump(g) { g.can = RULE.canFull; return [{ type: 'water' }]; },
  mill(g, s) {
    const out = [];
    for (const c of ['tuber', 'bean']) { const n = Math.min(WORK.hopper - s.load, has(g, c)); if (n > 0) { add(g, c, -n); s.load += n; out.push(gain(c, -n)); } }
    return [{ type: 'load', id: 'mill' }, ...out];
  },
  generator: () => [],
  gate_road: () => [],
  gate_rail(g, s) { s.load = 0; return [{ type: 'load', id: 'gate_rail' }, ...reward(g, GATE_REWARD.tray)]; },
  market_well: wellUse,
};
/** ผลตอนเช้าของเครื่องที่เดินอยู่ */
export function dawnMachines(g) {
  const out = [], { mill, pump, gate_rail: rail } = g.mach;
  if (mill.on && mill.load) { add(g, 'ration', mill.load); out.push(gain('ration', mill.load), { type: 'load', id: 'mill' }); mill.load = 0; }
  if (pump.on) flood(g);
  if (rail.on) rail.load = 1;
  wellDawn(g);
  return out;
}
/** เครื่องสูบรดผักที่ปลูกไว้ทุกแปลง */
export function flood(g) { for (const b of g.bed) if (b.s === SOIL.planted) b.wet = true; }
/** g.pump (0 ยังไม่ดู 1 ดูแล้ว 2 เดิน) ให้ไฟล์อื่นอ่านแบบเดิม */
function syncPump(g) { const p = g.mach.pump; g.pump = p.on ? 2 : p.seen ? 1 : 0; g.done = p.on; }

/* ---------- รถเก่าในที่ดิน : ค้นหากุญแจ แล้วถอดอะไหล่ ---------- */
export function carOffer(g) {
  if (!g.car) return { label: 'ค้นรถเก่า', anim: 'gather', tool: null, ms: 1600 };
  if (!g.strip) return { label: 'ถอดอะไหล่จากรถเก่า', anim: 'hammer', tool: 'tool_crowbar', ms: WORK.strip, stop: !g.shed && 'น็อตขึ้นสนิมแน่น ต้องมีชะแลงจากโรงเก็บของ' };
  return null;
}
export function carAct(g) {
  if (!g.car) { g.car = true; g.key = true; return [{ type: 'car' }, say('เจอกุญแจสนิมเขรอะใต้เบาะ น่าจะเป็นของโรงเก็บของ')]; }
  g.strip = true;
  for (const [id, n] of Object.entries(STRIP)) add(g, id, n);
  return [{ type: 'strip' }, ...Object.entries(STRIP).map(([id, n]) => gain(id, n)), say('ได้ยางเก่า เศษเหล็ก และสายทองแดง เอาไปทำอะไหล่ที่โต๊ะช่างได้')];
}

/* ---------- โต๊ะช่าง ---------- */
/** สูตรทั้งหมดพร้อมบอกว่าทำได้ไหม : [{ i, out, n, use, ok }] */
export const recipes = (g) => RECIPE.map((r, i) => ({ i, out: r.out[0], n: r.out[1], use: r.use, ok: Object.entries(r.use).every(([id, k]) => stock(g, id) >= k) }));
/** ทำอะไหล่ตามสูตรที่ i */
export function craft(g, i) {
  const r = RECIPE[i];
  if (!recipes(g)[i].ok) return [say('ของไม่พอทำ' + ITEM[r.out[0]])];
  for (const [id, k] of Object.entries(r.use)) take(g, id, k);
  add(g, r.out[0], r.out[1]);
  return [{ type: 'craft', part: r.out[0] }, gain(r.out[0], r.out[1])];
}
