// craftBookView.js — วาดหน้าทำของ : ตารางของแยกหมวดทางซ้าย แผ่นรายละเอียดทางขวา · รู้จักแค่ DOM ข้อมูลมาจาก row.sheet (craftBook.js)
// แตะวัตถุดิบ = ตารางทางซ้ายสว่างเฉพาะของที่ใช้มัน (แตะซ้ำเลิก) · ลูกศรเลือกของ Enter/Space ทำ
import { itemArt } from '../itemArt.js';
import { BOOK_TEXT as T, CRAFT_GROUPS } from './configCraft.js';

const WIDE = '(min-width:851px)', FAR = 10;   // FAR = แถวต่างกันถ่วงมากกว่าคอลัมน์ ตอนกดลูกศรขึ้นลง
const GO = Object.freeze(['Enter', 'NumpadEnter', 'Space']);
const el = (tag, cls, ...kids) => { const d = document.createElement(tag); if (cls) d.className = cls; d.append(...kids.filter((k) => k !== null)); return d; };
const icon = (id) => { const i = new Image(); i.src = itemArt(id); i.alt = ''; return i; };
function button(cls, onTap, ...kids) {
  const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', onTap);
  return b;
}
const heading = (text, hint) => el('div', 'cb-head', text, el('small', '', hint));

/* ---------- ซ้าย : ตาราง ---------- */
function tile(b, { row, sheet, i }) {
  const on = i === b.s.i, dim = b.s.by && !sheet.ids.includes(b.s.by), cls = `cb-tile${sheet.ok ? ' ready' : ''}${dim ? ' dim' : ''}`;
  const t = button(cls, () => b.select(i), b.fresh.has(row.id) ? el('span', 'cb-new', T.fresh) : null, sheet.ok ? el('span', 'cb-mark', '✓') : null, icon(row.icon), el('span', '', row.label));
  t.dataset.i = i; t.tabIndex = on ? 0 : -1; t.setAttribute('aria-pressed', String(on));
  return t;
}
function group(b, name, list) {
  const label = el('div', 'cb-label', name, el('small', '', T.count(list.length)));
  return el('section', 'cb-group', label, el('div', 'cb-grid', ...list.map((x) => tile(b, x))));
}
function library(b) {
  const { only, by, byName, i: now } = b.s, list = b.rows.map((row, i) => ({ row, i, sheet: row.sheet() }));
  const shown = list.filter((x) => !only || x.sheet.ok || x.i === now), users = list.filter((x) => x.sheet.ids.includes(by)).length;
  const groups = Object.entries(CRAFT_GROUPS).map(([id, name]) => [name, shown.filter((x) => x.sheet.group === id)]).filter(([, own]) => own.length);
  b.filter.textContent = only ? T.all(list.length) : T.ready(list.filter((x) => x.sheet.ok).length, list.length);
  b.filter.setAttribute('aria-pressed', String(only));
  const bar = by ? [button('cb-by', () => { b.light(null); b.draw(); }, icon(by), T.by(byName, users), el('span', 'cb-x', '✕'))] : [];
  b.left.replaceChildren(...bar, ...groups.map(([name, own]) => group(b, name, own)));
}

/* ---------- ขวา : รายละเอียด ---------- */
/** many = ช่องนี้มีของให้เลือกแทนกัน */
function material(b, o, many) {
  const cls = `cb-slot${o.short ? ' short' : ''}${b.s.by === o.id ? ' lit' : ''}`;
  const t = button(cls, () => b.material(o, many), icon(o.id), el('span', '', many && o.on ? `✓ ${o.name}` : o.name), el('b', '', `${o.have} / ${o.n}`));
  t.title = T.byHint(o.name); t.dataset.item = o.id;
  if (many) t.setAttribute('aria-pressed', String(o.on));
  return t;
}
const optionsOf = (b, options) => options.flatMap((o, k) => [...(k ? [el('i', '', T.or)] : []), material(b, o, options.length > 1)]);
function keepRow(keeps) {
  if (!keeps.length) return [];
  const list = keeps.map((k) => el('div', k.ok ? '' : 'short', icon(k.icon), `${k.name} ${k.ok ? '✓' : '✗'}`));
  return [heading(T.keep, T.keepHint), el('div', 'cb-keeps', ...list)];
}
function details(b, row, sheet) {
  const hero = el('div', 'cb-hero', icon(row.icon), el('div', '', el('small', '', sheet.tag), el('h2', '', row.label), el('p', '', sheet.why)));
  const notes = sheet.notes.map((n) => el('p', n.miss ? 'cb-note miss' : 'cb-note', n.text));
  b.sheet.replaceChildren(hero, heading(T.use, T.useHint), el('div', 'cb-slots', ...sheet.slots.flatMap((options) => optionsOf(b, options))), ...notes, ...keepRow(sheet.keeps));
}
function stepper(b, sheet) {
  const less = button('cb-step', () => b.count(-1), '−'), more = button('cb-step', () => b.count(1), '+');
  less.disabled = sheet.n <= 1; more.disabled = sheet.n >= sheet.most;
  less.setAttribute('aria-label', T.less); more.setAttribute('aria-label', T.more);
  return el('div', 'cb-many', less, el('b', '', String(sheet.n)), more);
}
function actions(b, sheet) {
  const canPin = !sheet.ok && sheet.pin !== null, label = sheet.pin ? T.unpin : T.pin;
  const go = button(canPin ? 'cb-go pin' : 'cb-go', () => b.go(), canPin ? label : sheet.go);
  go.disabled = !sheet.ok && !canPin;
  const own = sheet.own === null ? null : el('span', '', T.own(sheet.own));
  b.foot.replaceChildren(el('div', 'cb-line', sheet.most > 1 ? stepper(b, sheet) : null, own, el('span', 'cb-time', T.minutes(sheet.minutes))), go);
}

/* ---------- คีย์บอร์ด ---------- */
function nextTile(b, code) {
  const tiles = [...b.left.querySelectorAll('.cb-tile')], at = tiles.findIndex((t) => Number(t.dataset.i) === b.s.i);
  const dir = code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1, flat = code === 'ArrowLeft' || code === 'ArrowRight' || !matchMedia(WIDE).matches;
  if (flat) return tiles[at + dir];
  const from = tiles[at].getBoundingClientRect();
  const down = (t) => (t.getBoundingClientRect().top - from.top) * dir, cost = (t) => down(t) * FAR + Math.abs(t.getBoundingClientRect().left - from.left);
  return tiles.filter((t) => down(t) > 1).sort((p, q) => cost(p) - cost(q))[0];
}
function onKey(b, e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code.startsWith('Arrow')) {
    e.preventDefault(); const t = nextTile(b, e.code);
    if (t) b.select(Number(t.dataset.i));
  } else if (GO.includes(e.code) && e.target.closest('.cb-tile')) {
    e.preventDefault(); if (!e.repeat) b.go();
  }
}

/* ---------- ทั้งหน้า ---------- */
/** สิ่งที่ผู้เล่นสั่งได้ในหน้า · s = { i แถว, n จำนวน, alt วัตถุดิบที่เลือกแทน, only เฉพาะที่ทำได้, by วัตถุดิบที่ส่องอยู่ } */
function commands(b, { rows, pick, close }) {
  const { s, fresh } = b;
  return {
    select(i) { fresh.delete(rows[s.i].id); Object.assign(s, { i, n: 1, alt: undefined }); b.sheet.scrollTop = 0; b.draw(); },
    light(o) { s.by = o?.id ?? null; s.byName = o?.name ?? ''; },
    material(o, many) {
      const swap = many && !o.on;
      if (swap) { s.alt = o.id; s.n = 1; }
      b.light(!swap && s.by === o.id ? null : o); b.draw(`[data-item="${o.id}"]`);
    },
    count(d) { s.n += d; b.draw(`.cb-step:${d > 0 ? 'last' : 'first'}-of-type`); },
    go() {
      const { ok, pin } = rows[s.i].sheet(s);
      if (ok) { fresh.delete(rows[s.i].id); close(); pick(s.i, { n: s.n, alt: s.alt }); return; }
      if (pin !== null) { pick(s.i, { pin: true }); b.draw('.cb-go'); }
    },
  };
}
function openBook(card, fresh, start) {
  const { box, rows } = card, s = { i: start, n: 1, alt: undefined, only: false, by: null, byName: '' };
  const b = { rows, fresh, s, left: el('div', 'cb-left'), sheet: el('div', 'cb-sheet'), foot: el('div', 'cb-foot') };
  b.filter = button('cb-filter', () => { s.only = !s.only; b.draw('.cb-filter'); });
  /** focus = ปุ่มที่ต้องอยู่ใต้นิ้วต่อหลังวาดใหม่ (ไม่ใส่ = ช่องที่เลือก) */
  b.draw = (focus) => {
    const sheet = rows[s.i].sheet(s); library(b); details(b, rows[s.i], sheet); actions(b, sheet);
    const chosen = b.left.querySelector('.cb-tile[aria-pressed=true]'), aim = focus && box.querySelector(focus);
    chosen.scrollIntoView({ block: 'nearest', inline: 'nearest' }); (aim && !aim.disabled ? aim : chosen).focus({ preventScroll: true });
  };
  Object.assign(b, commands(b, card));
  const book = el('div', 'cb', b.filter, b.left, el('div', 'cb-right', b.sheet, b.foot));
  book.addEventListener('keydown', (e) => onKey(b, e));
  box.replaceChildren(book); b.draw();
}
/** ตัววาดให้ hud.paint · เปิดที่ของใหม่ที่ทำได้ก่อน แล้วของที่ทำได้ · known(id) = เพิ่งรู้สูตรนี้ */
export function createCraftBook() {
  const fresh = new Set();
  return {
    known: (id) => fresh.add(id),
    draw(card) {
      const { box, rows } = card, [first] = rows;
      if (!first.sheet) { box.replaceChildren(el('div', 'cb-none', el('b', '', first.label), el('p', '', first.sub))); return; }
      openBook(card, fresh, [rows.findIndex((r) => r.ok && fresh.has(r.id)), rows.findIndex((r) => r.ok), 0].find((i) => i >= 0));
    },
  };
}
