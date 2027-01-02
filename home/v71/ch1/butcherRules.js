// butcherRules.js — กติกาชำแหละ : ปุ่มที่ซาก แถวในหน้าทำของ และผลเมื่อท่าจบ (ของเข้าและออกพร้อมกันครั้งเดียว) · ตรรกะล้วน
// ซากบนพื้นถูกเก็บออกจากทุ่งโดย huntingRules.js แล้วเรียก yieldOf · ตัวที่หิ้วอยู่ใช้ cutBag
import { bladeWork, useBlade } from './mendRules.js';
import { add, gain, say } from '../bag.js';
import { ITEM } from '../config.js';
import { BUTCHER, BUTCHER_ACT, BUTCHER_TEXT as T } from './configButcher.js';
import { CRAFT_TEXT, KNIFE, TOOL_NAME } from './configCraft.js';
import { KNIFE_TOOL } from './configKnife.js';
import { CH1_WHERE } from './configSave.js';
import { hasTool, isChapter } from './mode.js';
import { reachable, spend } from './reachRules.js';
import { RATE } from './timeRules.js';

const WAYS = Object.freeze(Object.entries(BUTCHER).map(([id, w]) => Object.freeze({ id, ...w })));
export const wayOf = (id) => WAYS.find((w) => w.id === id) ?? null;
export const canCut = (g) => hasTool(g, KNIFE);
const ROUND = 5;
/** นาทีในเกมทั้งงาน : ระหว่างเล่นท่า + ที่เดินเพิ่มตอนจบ (ปัดทีละ 5) */
export const totalMin = (w, g) => {
  const { min, ms } = bladeWork(g, KNIFE, w);
  return Math.round((min + ms / 1000 * RATE) / ROUND) * ROUND;
};

/** งานชำแหละในรูป offer · ring = ขึ้นวงเวลา · halt = เดินหรือ Esc หยุดมือได้ · once = กดปุ่มค้างไม่เริ่มเอง */
const work = (g, kind, w) => bladeWork(g, KNIFE, { kind, way: w.id, label: w.label, anim: w.anim, tool: KNIFE_TOOL, ms: w.ms, min: w.min, ring: true, once: true, halt: T.stop });

/** ปุ่มที่ซาก prey · carry = ปุ่มเก็บทั้งซาก (มี i id at ครบ) → มีมีด : ชำแหละ + ปุ่มรอง · ไม่มีมีด : หิ้วทั้งตัวพร้อมคำบอก */
export function fieldOffer(g, prey, carry) {
  const ways = isChapter(g) ? WAYS.filter((w) => w.prey === prey) : [];
  if (!ways.length || carry.stop) return carry;
  const whole = ways.some((w) => w.from) ? { ...carry, label: T.whole, once: true } : null;
  if (!canCut(g)) return { ...(whole ?? carry), hint: T.needKnife };
  const [main, alt] = [...ways.map((w) => ({ ...work(g, BUTCHER_ACT.field, w), i: carry.i, id: carry.id, at: carry.at })), whole].filter(Boolean);
  return { ...main, hint: CRAFT_TEXT.time(totalMin(ways[0], g)), ...(alt ? { alt } : {}) };
}

/** ของที่ได้เข้ากระเป๋า → เหตุการณ์ */
export function yieldOf(g, w) {
  useBlade(g, KNIFE);
  const list = Object.entries(w.out);
  for (const [id, n] of list) add(g, id, n);
  return [...list.map(([id, n]) => gain(id, n)), ...(w.done ? [say(w.done)] : [])];
}

const inTown = (g) => g.where === CH1_WHERE;
/** แถวในหน้าทำของสำหรับตัวที่หิ้วอยู่ : [{ id, icon, label, sub, ok, offer }] */
export function bagRows(g) {
  return WAYS.filter((w) => w.from && reachable(g, w.from) > 0).map((w) => {
    const gets = Object.entries(w.out).map(([id, n]) => `${ITEM[id]} ×${n}`).join(' + ');
    const sub = [
      { text: CRAFT_TEXT.tool(TOOL_NAME[KNIFE]), miss: !canCut(g) }, ...(inTown(g) ? [{ text: T.town, miss: true }] : []),
      { text: `${T.gets(gets)} · ${CRAFT_TEXT.time(totalMin(w, g))}`, note: true },
    ];
    return { id: w.id, icon: w.icon, label: w.name, sub, ok: canCut(g) && !inTown(g), offer: { ...work(g, BUTCHER_ACT.bag, w), i: w.id } };
  });
}
/** ท่าจบ : ตรวจซ้ำ แล้วหักตัวที่หิ้วกับให้เนื้อพร้อมกัน */
export function cutBag(g, id) {
  const w = wayOf(id);
  if (!w?.from || !canCut(g)) return [];
  if (inTown(g)) return [say(T.town)];
  if (!reachable(g, w.from)) return [say(T.none)];
  spend(g, w.from, 1);
  return [gain(w.from, -1), ...yieldOf(g, w)];
}
