// boot.js — อ่านเซฟแล้วเปิดแผนที่ที่ตัวเราอยู่ (ฟาร์ม ป่า โรงสี ปั๊มน้ำมัน)
import { ITEM, PLACE, SITES } from './config.js';
import { guardPage } from './inputGuard.js';
import { makePlot } from './plot.js';
import { newGame } from './rules.js';
import { clockOf } from './ch1/bodyRules.js';
import { STORM, STORM_TEST } from './ch1/configStorm.js';
import { FIGHT } from './ch1/configWound.js';
import { askedFight, askedMode, liveMap } from './ch1/saveKey.js';
import { showSaveNotice } from './ch1/saveNotice.js';
import { loadSave } from './ch1/saveStore.js';
import { setPageText } from './ch1/pageText.js';

guardPage();
const MAPS = Object.freeze({ home: './main.js', forest: './forestMain.js' });
const P = makePlot();
const opened = loadSave(P);
if (opened.notice) showSaveNotice(opened.notice);
const saved = opened.saved ?? { g: newGame(P, { mode: askedMode() }), hero: PLACE.start, fresh: true };
setPageText(saved.g);
/* ทดสอบ : ?map=mill|garage|forest เปิดแผนที่นั้นตรง ๆ · ?arms=1 ได้ปืนสั้น ลูกซอง ธนู หน้าไม้พร้อมกระสุน (ใช้ในทุ่งล่า) · ?storm=1 พายุกำลังจะเข้าทุ่งล่า · ?mood=desert ทุ่งล่าเป็นทะเลทราย · ?fight=1 ระบบบาดแผล สัตว์ร้ายออก เซฟแยก · ?kit=1 ใส่อะไหล่ทุกอย่างในกระเป๋า (ไม่เซฟทับจนกว่าจะเล่นต่อ) */
const ask = new URLSearchParams(location.search);
/* เล่นจริงบนแผนที่ใหญ่ : เซฟที่อยู่บนแผนที่นั้นแล้วเปิดต่อที่เดิม ไม่ส่งกลับจุดเริ่ม */
/* ทดสอบการต่อสู้ : map ใช้เฉพาะตอนเริ่มเกมทดสอบใหม่ หลังจากนั้นเปิดต่อที่เดิม (ตายแล้วย้อนกลับไปถูกที่) */
const resume = (liveMap() && saved.g.where === liveMap()) || (askedFight() && !saved.fresh);
if (ask.get('map') && !resume) { saved.g.where = ask.get('map'); saved.g.enter = true; }
if (ask.get('kit')) { saved.g.shed = true; saved.g.can = 0; for (const id of Object.keys(ITEM)) saved.g.bag[id] = 9; }
if (ask.get('arms')) { const { GUN_IDS, TEST_AMMO } = await import('./guns/configGuns.js'); saved.g.tools ??= {}; for (const id of GUN_IDS) saved.g.tools[id] = 1; for (const [id, n] of Object.entries(TEST_AMMO)) saved.g.bag[id] = Math.max(n, saved.g.bag[id] ?? 0); }
if (ask.get(STORM_TEST.param)) saved.g.storm = { from: clockOf(saved.g) - STORM.warn + STORM_TEST.lead };
saved.g.fight = askedFight() ? 1 : undefined;
if (saved.g.fight && saved.g.fightKit !== FIGHT.kit) { for (const [id, n] of Object.entries(FIGHT.bag)) saved.g.bag[id] = Math.max(n, saved.g.bag[id] ?? 0); for (const id of FIGHT.tools) saved.g.tools[id] = 1; saved.g.fightKit = FIGHT.kit; }
saved.g.dry = ask.get('mood') === 'desert' || undefined;
const where = MAPS[saved.g.where] || SITES[saved.g.where]?.site ? saved.g.where : 'home';
document.getElementById('load').textContent = SITES[where]?.caption ?? 'กำลังเปิดฟาร์ม…';
const load = (file) => fetch(new URL(file, import.meta.url)).then((r) => r.json());
const [art, hoe2] = await Promise.all([load('art.json'), load('tool_hoe2.json')]);
art.tools.tool_hoe2 = hoe2;   // จอบใหม่ (tool_hoe2.json) · ของเดิมใน art.json คงไว้
if (SITES[where]?.site) {
  const [{ startSite }, { SITE }] = await Promise.all([import('./siteMain.js'), import(`./${where}Site.js`)]);
  startSite(SITE, saved, art);
} else (await import(MAPS[where])).start(saved, art);
