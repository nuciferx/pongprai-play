// state.js — ช่องสถานะที่เพิ่มในเซฟรุ่น 3 ทั้งโหมดเดิมและบทที่ 1 · ความหมายแต่ละช่องอยู่ใน .scratch/chapter-1/seams.md · ตรรกะล้วน
import { SITES } from '../config.js';
import { CH1_PLACES, CH1_START, CH1_WHERE, CLASSIC_TOOLS, MODE } from './configSave.js';

const flags = (ids) => Object.fromEntries(ids.map((id) => [id, 1]));
const common = () => ({ coins: 0, lights: 0, placed: [], junk: {}, sold: { day: 0, n: {} }, known: {} });

/** ได้ชะแลงกับเลื่อยเมื่อเปิดโรงเก็บของ */
export const grantShedTools = (g) => Object.assign(g.tools, flags(CLASSIC_TOOLS.shed));
/** ช่องใหม่ของเกมเดิม : มีบ้าน เครื่องมือตามที่เคยใช้ได้ รู้จักทุกแผนที่ */
export function classicState(g) {
  const tools = flags([...CLASSIC_TOOLS.always, ...(g.shed ? CLASSIC_TOOLS.shed : [])]);
  return { ...common(), mode: MODE.classic, home: true, tools, places: flags(['home', ...Object.keys(SITES)]), dawned: g.day };
}
/** ช่องใหม่ของบทที่ 1 รวมจุดเริ่มและของติดตัว */
const chapterState = (g) => ({
  ...common(), mode: MODE.chapter, mend: {}, home: false, tools: {}, places: flags(CH1_PLACES), dawned: g.day,
  where: CH1_WHERE, enter: true, bag: { ...CH1_START.bag },
});
/** เติมสถานะตามโหมดให้เกมที่เพิ่งสร้าง */
export const withMode = (g, mode) => Object.assign(g, mode === MODE.chapter ? chapterState(g) : classicState(g));
