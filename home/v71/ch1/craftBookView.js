// craftBookView.js — วาดหน้าทำของ : หมวดและของทางซ้าย รายละเอียดของชิ้นที่เลือกทางขวา ตรงกลางเห็นตัวเรา · รู้จักแค่ DOM ข้อมูลมาจาก row.sheet (craftBook.js)
// แตะวัตถุดิบ = ดูว่ามันใช้ทำอะไรได้อีก (แตะซ้ำเลิก) · ลูกศรเลือกของ Enter ทำ · จำหมวดและของที่เปิดค้างไว้
import { itemArt } from '../itemArt.js';
import { button, el, image } from '../play/dom.js';
import { page } from '../play/pageView.js';
import { ALL, BOOK_TEXT as T, CRAFT_GROUPS, CRAFT_PANEL, READY } from './configCraft.js';

const GO = Object.freeze(['Enter', 'NumpadEnter', 'Space']), FAR = 10;   // FAR = แถวต่างกันถ่วงมากกว่าคอลัมน์ ตอนกดลูกศรขึ้นลง
const icon = (id) => image(itemArt(id)), heading = (text, hint) => el('div', 'cb-head', text, el('small', '', hint));

/* ---------- ซ้าย : หมวดและของ ---------- */
const inGroup = (id) => (x) => id === ALL || (id === READY ? x.sheet.ok : x.sheet.group === id);
function shownOf(b, list) { return b.s.by ? list.filter((x) => x.sheet.ids.includes(b.s.by)) : list.filter(inGroup(b.s.cat)); }
function category(b, list, [id, { name, icon: pic }]) {
  const own = list.filter(inGroup(id)), on = !b.s.by && b.s.cat === id;
  const c = button('cb-cat', () => b.category(id), image(pic), el('span', '', name), el('small', '', String(own.length)));
  c.setAttribute('aria-pressed', String(on)); c.disabled = !own.length && !on; c.dataset.cat = id;
  return c;
}
function tile(b, { row, sheet, i }) {
  const on = i === b.s.i, t = button(sheet.ok ? 'cb-tile ready' : 'cb-tile', () => b.select(i), b.fresh.has(row.id) ? el('span', 'cb-new', T.fresh) : null, sheet.ok ? el('span', 'cb-mark', '✓') : null, icon(row.icon), el('span', '', row.label));
  t.dataset.i = i; t.tabIndex = on ? 0 : -1; t.setAttribute('aria-pressed', String(on));
  return t;
}
function library(b) {
  const list = b.rows.map((row, i) => ({ row, i, sheet: row.sheet() })), shown = shownOf(b, list);
  const head = b.s.by ? button('cb-by', () => { b.light(null); b.draw(); }, icon(b.s.by), el('span', '', T.by(b.s.byName, shown.length)), el('span', 'cb-x', '✕')) : null;
  const grid = shown.length ? el('div', 'cb-grid', ...shown.map((x) => tile(b, x))) : el('p', 'cb-empty', T.empty);
  b.cats.replaceChildren(...Object.entries(CRAFT_GROUPS).map((c) => category(b, list, c)));
  b.left.replaceChildren(...[head, grid].filter(Boolean));
}

/* ---------- ขวา : รายละเอียด ---------- */
/** many = ช่องนี้มีของให้เลือกแทนกัน */
function material(b, o, many) {
  const cls = `cb-slot${o.short ? ' short' : ''}${b.s.by === o.id ? ' lit' : ''}`;
  const t = button(cls, () => b.material(o, many), icon(o.id), el('span', '', many && o.on ? `✓ ${o.name}` : o.name), el('b', '', `${o.have} / ${o.n}`), o.near ? el('small', '', T.near(o.near)) : null);
  t.title = T.byHint(o.name); t.dataset.item = o.id;
  if (many) t.setAttribute('aria-pressed', String(o.on));
  return t;
}
const optionsOf = (b, options) => options.flatMap((o, k) => [...(k ? [el('i', '', T.or)] : []), material(b, o, options.length > 1)]);
function keepRow(keeps) {
  if (!keeps.length) return [];
  return [heading(T.keep, T.keepHint), el('div', 'cb-keeps', ...keeps.map((k) => el('div', k.ok ? '' : 'short', icon(k.icon), `${k.name} ${k.ok ? '✓' : '✗'}`)))];
}
function details(b, row, sheet) {
  const hero = el('div', 'cb-hero', icon(row.icon), el('div', '', el('small', '', sheet.tag), el('h2', '', row.label), el('p', '', sheet.why)));
  const notes = sheet.notes.map((n) => el('p', n.miss ? 'cb-note miss' : 'cb-note', n.text)), use = sheet.slots.length ? [heading(T.use, T.useHint), el('div', 'cb-slots', ...sheet.slots.flatMap((options) => optionsOf(b, options)))] : [];
  b.sheet.replaceChildren(hero, ...use, ...notes, ...keepRow(sheet.keeps));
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
  const tiles = [...b.left.querySelectorAll('.cb-tile')], at = tiles.findIndex((t) => Number(t.dataset.i) === b.s.i), dir = code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1;
  if (at < 0) return tiles[0];
  if (code === 'ArrowLeft' || code === 'ArrowRight') return tiles[at + dir];
  const from = tiles[at].getBoundingClientRect(), down = (t) => (t.getBoundingClientRect().top - from.top) * dir, cost = (t) => down(t) * FAR + Math.abs(t.getBoundingClientRect().left - from.left);
  return tiles.filter((t) => down(t) > 1).sort((p, q) => cost(p) - cost(q))[0];
}
function onKey(b, e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code.startsWith('Arrow')) { e.preventDefault(); const t = nextTile(b, e.code); if (t) b.select(Number(t.dataset.i)); return; }
  if (GO.includes(e.code) && e.target.closest('.cb-tile')) { e.preventDefault(); if (!e.repeat) b.go(); }
}

/* ---------- ทั้งหน้า ---------- */
/** สิ่งที่ผู้เล่นสั่งได้ · s = { i แถว, n จำนวน, alt วัตถุดิบที่เลือกแทน, cat หมวด, by วัตถุดิบที่ส่องอยู่ } · mem = { cat, id } จำข้ามการเปิด */
function commands(b, { rows, pick, close }, mem) {
  const { s, fresh } = b, first = () => shownOf(b, rows.map((row, i) => ({ row, i, sheet: row.sheet() })))[0]?.i ?? s.i;
  return {
    select(i) { fresh.delete(rows[s.i].id); mem.id = rows[i].id; Object.assign(s, { i, n: 1, alt: undefined }); b.sheet.scrollTop = 0; b.draw(); },
    category(id) { b.light(null); s.cat = mem.cat = id; b.select(first()); },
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
function openBook(card, fresh, mem, start, pages) {
  const { box, rows } = card, s = { i: start, n: 1, alt: undefined, cat: mem.cat, by: null, byName: '' };
  const b = { rows, fresh, s, cats: el('nav', 'cb-cats'), left: el('div', 'cb-list'), sheet: el('div', 'cb-sheet'), foot: el('div', 'cb-foot') };
  if (!inGroup(s.cat)({ sheet: rows[start].sheet() })) s.cat = ALL;
  /** focus = ปุ่มที่ต้องอยู่ใต้นิ้วต่อหลังวาดใหม่ (ไม่ใส่ = ช่องที่เลือก) */
  b.draw = (focus) => {
    const sheet = rows[s.i].sheet(s); library(b); details(b, rows[s.i], sheet); actions(b, sheet);
    const chosen = b.left.querySelector('.cb-tile[aria-pressed=true]'), aim = focus && box.querySelector(focus);
    chosen?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); (aim && !aim.disabled ? aim : chosen)?.focus({ preventScroll: true });
  };
  Object.assign(b, commands(b, card, mem));
  const book = page(CRAFT_PANEL, pages, card.close, el('section', 'pk-side cb-left', b.cats, b.left), el('section', 'pk-side cb-right', b.sheet, b.foot));
  book.addEventListener('keydown', (e) => onKey(b, e));
  box.replaceChildren(book); b.draw(); b.cats.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** ตัววาดให้ hud.paint · เปิดที่ของที่ขอ (focus) ของใหม่ที่ทำได้ ของที่เปิดค้างไว้ แล้วของที่ทำได้ · known(id) = เพิ่งรู้สูตรนี้ · pages() = ทางไปหน้าอื่น */
export function createCraftBook(pages) {
  const fresh = new Set(), mem = { cat: ALL, id: null }; let ask = null;
  return {
    known: (id) => fresh.add(id), focus(id) { ask = id; },
    draw(card) {
      const { box, rows } = card, [first] = rows;
      if (!first.sheet) { box.replaceChildren(page(CRAFT_PANEL, pages(), card.close, el('section', 'pk-side cb-none', el('b', '', first.label), el('p', '', first.sub)))); return; }
      const at = (test) => rows.findIndex(test), want = ask; ask = null;
      openBook(card, fresh, mem, [at((r) => r.id === want), at((r) => r.ok && fresh.has(r.id)), at((r) => r.id === mem.id), at((r) => r.ok), 0].find((i) => i >= 0), pages());
    },
  };
}
