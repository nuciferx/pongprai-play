// boot.js — อ่านเซฟแล้วเปิดแผนที่ที่ตัวเราอยู่ (ฟาร์ม ป่า โรงสี ปั๊มน้ำมัน)
import { ITEM, PLACE, RULE, SITES } from './config.js';
import { guardPage } from './inputGuard.js';
import { makePlot } from './plot.js';
import { newGame, unpack } from './rules.js';

guardPage();
const MAPS = Object.freeze({ home: './main.js', forest: './forestMain.js' });
const P = makePlot();
let saved = null;
try { saved = unpack(localStorage.getItem(RULE.save), P); } catch { /* ที่เก็บถูกปิด */ }
saved ??= { g: newGame(P), hero: PLACE.start, fresh: true };
/* ทดสอบ : ?map=mill|garage|forest เปิดแผนที่นั้นตรง ๆ · ?kit=1 ใส่อะไหล่ทุกอย่างในกระเป๋า (ไม่เซฟทับจนกว่าจะเล่นต่อ) */
const ask = new URLSearchParams(location.search);
if (ask.get('map')) { saved.g.where = ask.get('map'); saved.g.enter = true; }
if (ask.get('kit')) { saved.g.shed = true; saved.g.can = 0; for (const id of Object.keys(ITEM)) saved.g.bag[id] = 9; }
const where = MAPS[saved.g.where] || SITES[saved.g.where]?.site ? saved.g.where : 'home';
document.getElementById('load').textContent = SITES[where]?.caption ?? 'กำลังเปิดฟาร์ม…';
const load = (file) => fetch(new URL(file, import.meta.url)).then((r) => r.json());
const [art, hoe2] = await Promise.all([load('art.json'), load('tool_hoe2.json')]);
art.tools.tool_hoe2 = hoe2;   // จอบใหม่ (tool_hoe2.json) · ของเดิมใน art.json คงไว้
if (SITES[where]?.site) {
  const [{ startSite }, { SITE }] = await Promise.all([import('./siteMain.js'), import(`./${where}Site.js`)]);
  startSite(SITE, saved, art);
} else (await import(MAPS[where])).start(saved, art);
