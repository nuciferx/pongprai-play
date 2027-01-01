// bundleRules.js — ของในห่อผ้า : ของติดตัว ทำอะไรจากชิ้นไหนได้ และประกบสองชิ้นได้อะไร · ตรรกะล้วน
import { has } from '../bag.js';
import { ITEM } from '../config.js';
import { bagRows } from '../ch1/butcherRules.js';
import { GUIDES } from '../ch1/configGuide.js';
import { KNIFE, RECIPES } from '../ch1/configCraft.js';
import { MACHETE } from '../ch1/configMow.js';
import { SPEAR_ID } from '../ch1/configPole.js';
import { CLUB, CLUB_VIEW } from '../ch1/configClub.js';
import { COIN, MATCH } from '../ch1/configShop.js';
import { TORCH } from '../ch1/configTorch.js';
import { linesOf, planOf, recipesOf } from '../ch1/craftRules.js';
import { hasTool } from '../ch1/mode.js';
import { torchLeft } from '../ch1/torchRules.js';

export const TOOLS = Object.freeze({ [KNIFE]: RECIPES[KNIFE].name, [MACHETE]: RECIPES[MACHETE].name, [SPEAR_ID]: RECIPES[SPEAR_ID].name, [CLUB]: CLUB_VIEW.name, ...Object.fromEntries(Object.entries(GUIDES).map(([id, x]) => [id, x.name])) });
export const nameOf = (id) => ITEM[id] ?? TOOLS[id] ?? { [COIN]: 'เหรียญ', [MATCH]: 'ไม้ขีด' }[id] ?? id;

/** ของติดตัวที่ไม่กินช่องในเป้ : เครื่องมือ คบที่ใช้ค้างไว้ เหรียญ → [{ key, n (0 = ชิ้นเดียว ไม่นับ) }] */
export function gearOf(g) {
  const used = torchLeft(g) > 0 && !has(g, TORCH) ? [{ key: TORCH, n: 0 }] : [];
  return [...Object.keys(TOOLS).filter((id) => hasTool(g, id)).map((key) => ({ key, n: 0 })), ...used, ...(g.coins > 0 ? [{ key: COIN, n: g.coins }] : [])];
}

const partsOf = (r) => [...Object.keys(r.use ?? {}), ...Object.keys(r.need?.bag ?? {})].flatMap((k) => k.split('|')).concat(r.need?.tools ?? []);
const swapsOf = (r) => Object.keys(r.use ?? {}).filter((k) => k.includes('|')).flatMap((k) => k.split('|'));
const missOf = (g, r, opts) => linesOf(g, r, opts).filter((l) => l.miss).map((l) => l.text);
/** สูตรหนึ่งในรูปที่หน้าห่อผ้าใช้ : most = ทำรวดเดียวได้กี่ชิ้น */
function recipeEntry(g, r, alt) {
  const opts = alt ? { alt } : {}, miss = missOf(g, r, opts);
  let most = miss.length ? 0 : 1;
  while (most && most < (r.many ?? 1) && planOf(g, r, { ...opts, n: most + 1 }).ok) most++;
  return { kind: 'make', id: r.id, name: r.name, icon: r.icon, ok: !miss.length, miss, most, opts, pinned: g.pin === r.id, recipe: r };
}
const cutEntry = (row) => ({ kind: 'cut', id: row.id, name: row.label, icon: row.icon, ok: row.ok, miss: row.sub.filter((l) => l.miss).map((l) => l.text), most: 1, offer: row.offer });
/** สิ่งที่ทำจาก id ได้ (สูตรที่รู้แล้ว + ชำแหละ) : ทำได้เลยขึ้นก่อน */
export function usesOf(g, id) {
  const cuts = id === KNIFE || id === 'rabbit' ? bagRows(g).map(cutEntry) : [];
  return [...cuts, ...recipesOf(g).filter((r) => partsOf(r).includes(id)).map((r) => recipeEntry(g, r))].sort((a, b) => b.ok - a.ok || a.miss.length - b.miss.length);
}
const isPair = (a, b, x, y) => (a === x && b === y) || (a === y && b === x);
/** ลาก a ไปประกบ b → { light: true } จุดคบ | { list: [ทำได้] } | { near: สูตรที่ขาดน้อยสุด } | null เข้ากันไม่ได้ */
export function combine(g, a, b) {
  if (isPair(a, b, TORCH, MATCH)) return { light: true };
  if (isPair(a, b, KNIFE, 'rabbit')) { const [cut] = bagRows(g).map(cutEntry); return cut?.ok ? { list: [cut] } : cut ? { near: cut } : null; }
  const both = recipesOf(g).filter((r) => { const p = partsOf(r); return a !== b && p.includes(a) && p.includes(b); });
  const list = both.map((r) => recipeEntry(g, r, swapsOf(r).find((id) => id === a || id === b)));
  const ready = list.filter((x) => x.ok);
  if (ready.length) return { list: ready };
  return list.length ? { near: list.sort((x, y) => x.miss.length - y.miss.length)[0] } : null;
}
