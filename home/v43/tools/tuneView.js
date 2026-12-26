// tuneView.js — หน้าตั้งค่า : วาดหมวดและแถบเลื่อนจาก tuneSchema.js · อ่านค่าเริ่มจาก config ผ่าน defaultOf · บันทึกลง localStorage ผ่าน tune.js
import '../config.js';   // ให้ config ลงทะเบียนค่าเริ่มกับ tuned() ก่อนอ่านค่าเริ่ม
import '../ch1/configTuned.js';
import { TUNE_GROUPS } from '../tuneSchema.js';
import { defaultOf, loadTune, saveTune, valid } from '../tune.js';
import { qualityView } from './qualityView.js';

const TEXT = {
  was: 'ค่าเริ่ม ', reset: 'คืนค่า', changed: ' รายการต่างจากเดิม',
  saved: 'บันทึกแล้ว · โหลดเกมใหม่เพื่อใช้ค่าใหม่', cleared: 'คืนค่าเริ่มทั้งหมดแล้ว · โหลดเกมใหม่เพื่อใช้ค่าเดิม',
  unsaved: 'ยังไม่ได้บันทึก · กด “บันทึก”', fail: 'บันทึกไม่ได้ (เบราว์เซอร์ปิดการเก็บข้อมูล)',
};
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };

const draft = {};   // key → ค่าที่ต่างจากค่าเริ่ม (เฉพาะที่ผ่านตรวจ)
const views = [];   // { sync } ของทุกรายการ
for (const [k, v] of Object.entries(loadTune())) if (valid(k, v) && v !== defaultOf(k)) draft[k] = v;

const clean = (n, step) => Number(n.toFixed(Math.max(0, -Math.floor(Math.log10(step)) + 1)));
const current = (item) => draft[item.key] ?? defaultOf(item.key);

function status(text, done = false) { const s = $('status'); s.textContent = text; s.classList.toggle('done', done); }
function setValue(item, raw) {
  const n = clean(Number(raw), item.step);
  if (!Number.isFinite(n) || !valid(item.key, n)) return false;
  if (n === defaultOf(item.key)) delete draft[item.key]; else draft[item.key] = n;
  status(TEXT.unsaved);
  return true;
}

function itemView(item, group) {
  const def = defaultOf(item.key);
  const range = make('input', { type: 'range', min: item.min, max: item.max, step: item.step });
  const num = make('input', { type: 'number', inputMode: 'decimal', min: item.min, max: item.max, step: item.step });
  const was = make('span', { className: 'was' });
  const box = make('div', { className: 'item' },
    make('div', { className: 'top' }, make('strong', { textContent: item.name }), was),
    make('p', { className: 'note', textContent: item.note }),
    make('div', { className: 'row' }, range, num, make('span', { className: 'unit', textContent: item.unit }), make('button', { textContent: TEXT.reset })));
  const sync = () => {
    const v = current(item);
    range.value = v; num.value = v;
    box.toggleAttribute('data-changed', item.key in draft);
    was.textContent = TEXT.was + def;
    group.refresh();
  };
  range.addEventListener('input', () => { if (setValue(item, range.value)) sync(); });
  num.addEventListener('change', () => { setValue(item, num.value); sync(); });
  box.querySelector('button').addEventListener('click', () => { delete draft[item.key]; status(TEXT.unsaved); sync(); });
  views.push({ sync });
  return { box, sync };
}

function groupView(group) {
  const count = make('span', { className: 'count' });
  const det = make('details', {}, make('summary', {}, make('span', { textContent: group.name }), count));
  const state = { refresh() {
    const n = group.items.filter((i) => i.key in draft).length;
    count.textContent = n + TEXT.changed; det.toggleAttribute('data-changed', n > 0);
  } };
  const syncs = group.items.map((item) => { const v = itemView(item, state); det.append(v.box); return v.sync; });
  syncs.forEach((s) => s());
  return det;
}

/** มาจากบทไหน กลับไปบทนั้น (?ch=1) */
function keepChapter() { const back = document.querySelector?.('nav a'); if (back) back.search = location.search; }

function init() {
  keepChapter();
  $('groups').append(qualityView(), ...TUNE_GROUPS.map(groupView));
  $('save').addEventListener('click', () => (saveTune(draft) ? status(TEXT.saved, true) : status(TEXT.fail)));
  $('resetAll').addEventListener('click', () => {
    for (const k of Object.keys(draft)) delete draft[k];
    views.forEach((v) => v.sync());
    status(saveTune(draft) ? TEXT.cleared : TEXT.fail, true);
  });
}
init();
