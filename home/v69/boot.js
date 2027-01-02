// boot.js — อ่านเซฟแล้วเปิดแผนที่ที่ตัวเราอยู่ (ฟาร์ม ป่า โรงสี ปั๊มน้ำมัน)
import { DefaultLoadingManager } from 'three';
import { ART_BYTES, LOAD_TEXT } from './configLoad.js';
import { loader } from './loadScreen.js';
import { isChapter } from './ch1/mode.js';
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
import { SAVE_QUERY } from './ch1/configSave.js';
import { setPageText } from './ch1/pageText.js';

guardPage();
/* เปิดเว็บเปล่า ๆ = เกมปัจจุบัน (บทที่ 1 บนแผนที่ใหญ่) · ฟาร์มเก่าเปิดที่ ?ch=0 */
if (!location.search) history.replaceState(null, '', `?${SAVE_QUERY.name}=${SAVE_QUERY.chapter}`);
const MAPS = Object.freeze({ home: './main.js', forest: './forestMain.js' });
const P = makePlot();
const opened = loadSave(P);
if (opened.notice) showSaveNotice(opened.notice);
const saved = opened.saved ?? { g: newGame(P, { mode: askedMode() }), hero: PLACE.start, fresh: true };
setPageText(saved.g);
/* ทดสอบ : ?map=mill|garage|forest เปิดแผนที่นั้นตรง ๆ · ?arms=1 ได้ปืนสั้น ลูกซอง ธนู หน้าไม้พร้อมกระสุน (ใช้ในทุ่งล่า) · ?storm=1 พายุกำลังจะเข้าทุ่งล่า · ?mood=cold ทุ่งหิมะเดิม · ?fight=1 ระบบบาดแผล สัตว์ร้ายออก เซฟแยก · ?kit=1 ใส่อะไหล่ทุกอย่างในกระเป๋า (ไม่เซฟทับจนกว่าจะเล่นต่อ) */
const ask = new URLSearchParams(location.search);
/* เล่นจริงบนแผนที่ใหญ่ : เซฟที่อยู่บนแผนที่นั้นแล้วเปิดต่อที่เดิม ไม่ส่งกลับจุดเริ่ม */
/* ทดสอบการต่อสู้ : map ใช้เฉพาะตอนเริ่มเกมทดสอบใหม่ หลังจากนั้นเปิดต่อที่เดิม (ตายแล้วย้อนกลับไปถูกที่) */
const resume = (liveMap() && saved.g.where === liveMap()) || (askedFight() && !saved.fresh);
const wanted = ask.get('map') ?? liveMap();   // ไม่ระบุ = แผนที่ใหญ่ ซึ่งเป็นแผนที่หลักของบทที่ 1
if (wanted && !resume) { saved.g.where = wanted; saved.g.enter = true; }
if (ask.get('kit')) { saved.g.shed = true; saved.g.can = 0; for (const id of Object.keys(ITEM)) saved.g.bag[id] = 9; }
if (ask.get('arms')) { const { GUN_IDS, TEST_AMMO } = await import('./guns/configGuns.js'); saved.g.tools ??= {}; for (const id of GUN_IDS) saved.g.tools[id] = 1; for (const [id, n] of Object.entries(TEST_AMMO)) saved.g.bag[id] = Math.max(n, saved.g.bag[id] ?? 0); }
if (ask.get(STORM_TEST.param)) saved.g.storm = { from: clockOf(saved.g) - STORM.warn + STORM_TEST.lead };
saved.g.fight = askedFight() ? 1 : undefined;
if (saved.g.fight && saved.g.fightKit !== FIGHT.kit) { for (const [id, n] of Object.entries(FIGHT.bag)) saved.g.bag[id] = Math.max(n, saved.g.bag[id] ?? 0); for (const id of FIGHT.tools) saved.g.tools[id] = 1; saved.g.fightKit = FIGHT.kit; }
saved.g.dry = ask.get('mood') !== 'cold' || undefined;   // ตอนนี้ทั้งโลกแห้งแล้ง (mood/configMood.js)
const where = MAPS[saved.g.where] || SITES[saved.g.where]?.site ? saved.g.where : 'home';
loader.start({ place: SITES[where]?.name ?? LOAD_TEXT.home, tips: isChapter(saved.g), hasSave: !!opened.saved, assets: DefaultLoadingManager });
loader.done('save');
/** อ่านทีละก้อนเพื่อนับไบต์จริง · เบราว์เซอร์ไม่มี body stream → r.json() */
async function readCounted(r, size, onPart) {
  if (!r.body?.getReader) return r.json();
  const reader = r.body.getReader(), chunks = [];
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length; onPart(got / size);
  }
  return new Response(new Blob(chunks)).json();
}
/** ไฟล์หลัก : พลาดแล้วม่านโหลดบอกชื่อไฟล์ */
async function load(file, step, size) {
  try {
    const r = await fetch(new URL(file, import.meta.url));
    if (!r.ok) throw new Error(`${file} ${r.status}`);
    const data = size ? await readCounted(r, size, (k) => loader.part(step, k)) : await r.json();
    loader.done(step);
    return data;
  } catch (e) { loader.fail(file); throw e; }
}
const [art, hoe2] = await Promise.all([load('art.json', 'art', ART_BYTES), load('tool_hoe2.json', 'hero')]);
art.tools.tool_hoe2 = hoe2;   // จอบใหม่ (tool_hoe2.json) · ของเดิมใน art.json คงไว้
/** โค้ดแผนที่ : พลาดแล้วม่านโหลดบอกชื่อไฟล์ */
const code = (file) => import(file).catch((e) => { loader.fail(file.replace('./', '')); throw e; });
if (SITES[where]?.site) {
  const [{ startSite }, { SITE }] = await Promise.all([code('./siteMain.js'), code(`./${where}Site.js`)]);
  loader.done('code');
  await startSite(SITE, saved, art);
} else {
  const map = await code(MAPS[where]);
  loader.done('code');
  await map.start(saved, art);
}
