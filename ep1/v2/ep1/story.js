// story.js — กติกาที่ 1 : สถานะ ของบนพื้น น้ำหนักที่แบก ประตูสถานี สะพาน เป้าหมาย · ไม่รู้จักภาพ น้ำ และ DOM
import { EP, ITEM, LIMIT, PLANKS, SPILL, TEXT } from './config.js';

const B = EP.bridge, L = EP.log;
const say = (text) => ({ type: 'say', text });
const round = (n) => Math.round(n * 10) / 10;

export function newStory() {
  return {
    phase: 'open', door: false, powered: false, bridge: 'ok', sawBridge: false, bag: ['lunch'],
    items: [...SPILL.map(([id, x, z]) => ({ id, x, z, on: true, shown: false })), ...PLANKS.map(([x, z]) => ({ id: 'plank', x, z, on: true, shown: true }))],
  };
}
export const weight = (g) => round(g.bag.reduce((s, id) => s + ITEM[id].kg, 0));
export const count = (g, id) => g.bag.filter((x) => x === id).length;
const canFix = (g) => count(g, 'plank') >= 2 && count(g, 'rope') >= 1;
/** ของชิ้นล่าสุดที่วางได้ */
export const droppable = (g) => [...g.bag].reverse().find((id) => !ITEM[id].keep) ?? null;

/** สิ่งที่อยู่ตรงหน้าได้ : ของบนพื้น ประตูสถานี ปลายสะพานทั้งสองฝั่ง */
export function storyThings(g, F) {
  const out = g.items.map((it, i) => (it.on && it.shown ? { kind: 'item', i, x: it.x, z: it.z, r: 0.22 } : null)).filter(Boolean);
  if (g.phase === 'open') out.push({ kind: 'door', ...F.door, r: 0.5 });
  if (g.bridge === 'broken') for (const s of [-1, 1]) out.push({ kind: 'bridge', x: B.x + s * (B.len / 2 + 0.35), z: B.z, r: 0.7 });
  return out;
}

/** ตารางสิ่งที่ทำได้ (ใช้กับ offerAt ของ rules.js) */
export const OFFERS = Object.freeze({
  item(g, i) {
    const it = g.items[i], I = ITEM[it.id], w = weight(g);
    if (w + I.kg > LIMIT + 1e-6) return { label: `${I.name} ${I.kg} กก.`, stop: TEXT.heavy(w) };
    return { label: `เก็บ${I.name} · ${I.kg} กก.`, anim: 'gather', tool: null, ms: 700 };
  },
  door(g) {
    if (!g.door) return { label: 'ไขกุญแจเข้าสถานี', anim: 'pick', tool: null, ms: 900 };
    return g.powered ? null : { label: 'เปลี่ยนชุดจ่ายไฟ', anim: 'hammer', tool: 'tool_hammer', ms: 3000 };
  },
  bridge(g) {
    if (canFix(g)) return { label: 'ซ่อมสะพาน', anim: 'hammer', tool: 'tool_hammer', ms: 4200 };
    return { label: 'สะพานหัก', stop: TEXT.bridgeNeed };
  },
});

const DO = {
  item(g, o) {
    const it = g.items[o.i]; it.on = false; g.bag.push(it.id);
    return [{ type: 'pick', id: it.id }, ...(it.id === 'notebook' ? [say(TEXT.notebook)] : [])];
  },
  door(g) {
    if (!g.door) { g.door = true; return [{ type: 'door' }]; }
    g.powered = true; return [{ type: 'glass' }, say(TEXT.glass)];
  },
  bridge(g) {
    for (const id of ['plank', 'plank', 'rope']) g.bag.splice(g.bag.indexOf(id), 1);
    g.bridge = 'fixed'; return [{ type: 'fixed' }, say(TEXT.bridgeFixed)];
  },
};
export function storyAct(g, o) {
  if (o.stop) { if (o.kind === 'bridge') g.sawBridge = true; return [say(o.stop)]; }
  return DO[o.kind](g, o);
}
/** วางของชิ้นล่าสุดลงตรงเท้า (หยิบคืนได้) */
export function drop(g, at) {
  const id = droppable(g); if (!id) return [];
  g.bag.splice(g.bag.lastIndexOf(id), 1); g.items.push({ id, x: at.x, z: at.z, on: true, shown: true });
  return [{ type: 'drop', id }];
}
/** แผ่นดินไหว : ของบนชั้นร่วงออกมา สะพานหัก */
export function quake(g) { g.phase = 'flood'; g.bridge = 'broken'; g.items.forEach((it) => { it.shown = true; }); }

/** เป้าหมายตอนนี้ → { text, at } · ลูกศรชี้ทางข้ามที่ทำได้จริงตามของที่แบก */
export function goalOf(g, F, hero) {
  if (g.phase === 'open') return { text: TEXT.goalWork, at: F.door };
  if (g.phase === 'end') return { text: TEXT.goalHill, at: null };
  if (!g.bag.includes('radio')) { const r = g.items.find((it) => it.id === 'radio' && it.on); return { text: TEXT.goalRadio, at: r ?? null }; }
  const east = hero.x > -3.2;
  if (east && g.bridge === 'broken' && canFix(g)) return { text: TEXT.goalHill, at: { x: B.x + B.len / 2 + 0.35, z: B.z } };
  if (east && g.bridge === 'broken' && g.sawBridge && hero.z < L.z - 1) return { text: TEXT.goalHill, at: { x: L.x1 + 0.5, z: L.z } };
  return { text: TEXT.goalHill, at: EP.hill };
}
export const reached = (g, p) => g.phase === 'flood' && g.bag.includes('radio') && Math.hypot(p.x - EP.hill.x, p.z - EP.hill.z) < EP.hill.r;
