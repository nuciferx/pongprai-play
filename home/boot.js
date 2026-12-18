// boot.js — อ่านเซฟแล้วเปิดแผนที่ที่ตัวเราอยู่ (ที่ดิน หรือ ป่า)
import { PLACE, RULE } from './config.js';
import { makePlot } from './plot.js';
import { newGame, unpack } from './rules.js';

const MAPS = Object.freeze({ home: './main.js', forest: './forestMain.js' });
const P = makePlot();
let saved = null;
try { saved = unpack(localStorage.getItem(RULE.save), P); } catch { /* ที่เก็บถูกปิด */ }
saved ??= { g: newGame(P), hero: PLACE.start, fresh: true };
const where = MAPS[saved.g.where] ? saved.g.where : 'home';
document.getElementById('load').textContent = where === 'forest' ? 'กำลังเดินเข้าป่า…' : 'กำลังเปิดที่ดิน…';
const [art, map] = await Promise.all([fetch(new URL('art.json', import.meta.url)).then((r) => r.json()), import(MAPS[where])]);
map.start(saved, art);
