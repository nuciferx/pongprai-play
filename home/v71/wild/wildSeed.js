// wildSeed.js — เลขแผนที่สุ่มจากลิงก์ : ไม่มีเลข = สุ่มให้แล้วใส่ในลิงก์ (โหลดซ้ำหรือส่งลิงก์ต่อได้แผนที่เดิม)
import { WILD_GRID, WILD_ID, WILD_QUERY as Q } from './configWild.js';

const here = () => new URLSearchParams(globalThis.location?.search ?? '');
export const askedWild = () => here().get(Q.map) === WILD_ID;
export const anySeed = () => 1 + Math.floor(Math.random() * WILD_GRID.seeds);
/** ลิงก์เดิมแต่เปลี่ยนเลข */
export function linkOf(seed) { const ask = here(); ask.set(Q.seed, String(seed)); return `?${ask}`; }
export function wildSeed() {
  const text = here().get(Q.seed) ?? '', seed = /^\d{1,6}$/.test(text) ? Number(text) : 0;
  if (seed) return seed;
  const made = anySeed(); globalThis.history?.replaceState(null, '', linkOf(made));
  return made;
}
