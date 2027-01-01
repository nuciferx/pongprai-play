// lootView.js — หน้าเก็บของ : ซ้าย = ของที่วางอยู่บนพื้น · ขวา = ในเป้ · เลือกแล้วกดเก็บหรือใช้ ลากข้ามฝั่งได้ ที่ไม่หยิบอยู่ตรงนั้นต่อ
// ไม่มีกติกาในนี้ : ทำผ่าน ch1/lootRules.js แล้วส่งเหตุการณ์กลับทาง api.play
import { LOOT_KEYS } from '../ch1/configKeys.js';
import { lootKg, lootName, putBack, takeAll, takeLoot, useLoot, useOf } from '../ch1/lootRules.js';
import { usesOf } from './bundleRules.js';
import { GROUND, LOOT_CARD, LOOT_TEXT as T, PACK } from './configPack.js';
import { button, el, image } from './dom.js';
import { itemArt } from '../itemArt.js';
import { gridOf, pieceOf } from './packGrid.js';
import { arrange, insideOf, outsideOf, piecesOf } from './packRules.js';

const NAMES = 4;
/** จัดของบนพื้น · ชิ้นที่ค้างอยู่จากรอบก่อนไม่ขยับที่ */
const layout = (d) => arrange(piecesOf(d.bag), GROUND.w, GROUND.most).placed;
function sync(s) {
  const left = { ...s.d.bag };
  s.pieces = s.pieces.map((p) => { const n = Math.min(p.n, left[p.key] ?? 0); left[p.key] -= n; return { ...p, n }; }).filter((p) => p.n > 0);
  if (Object.values(left).some((n) => n > 0)) s.pieces = layout(s.d);
}
const usedFor = (g, key) => { const names = usesOf(g, key).map((x) => x.name).slice(0, NAMES); return names.length ? T.usedFor(names.join(' · ')) : ''; };

function piece(v, side, p, picked) {
  const other = side === 'ground' ? 'pack' : 'ground';
  return pieceOf(p, { name: lootName(p.key), picked }, {
    pick: () => v.pick(side, p), over: (node) => { const zone = node?.closest?.('[data-side]'); return zone?.dataset.side === other ? { node: zone } : null; },
    drop: () => (side === 'ground' ? v.take(p) : v.put(p)),
  });
}
const isPicked = (s, side, p) => s.side === side && s.key === p.key && s.x === p.x && s.y === p.y;
function groundSide(v) {
  const { s } = v, rows = Math.max(GROUND.least, ...s.pieces.map((p) => p.y + p.h));
  const box = el('section', 'pl-side pl-ground', el('h3', '', s.d.name ?? T.ground), gridOf(GROUND.w, rows, s.pieces.map((p) => piece(v, 'ground', p, isPicked(s, 'ground', p))))); box.dataset.side = 'ground';
  return box;
}
function packSide(v) {
  const { s, g } = v, { placed, over } = arrange(piecesOf(insideOf(g))), loose = [...outsideOf(g).map((p) => ({ ...p, note: T.straps })), ...over.map((p) => ({ key: p.key, n: p.n, note: T.over }))];
  const straps = el('div', 'pg-straps', ...loose.map((p) => el('div', '', piece(v, 'pack', p, isPicked(s, 'pack', p)), el('small', '', p.note))));
  const box = el('section', 'pl-side pl-pack', el('h3', '', T.pack), gridOf(PACK.w, PACK.h, placed.map((p) => piece(v, 'pack', p, isPicked(s, 'pack', p)))), loose.length ? straps : null); box.dataset.side = 'pack';
  return box;
}
/** ปุ่มพร้อมคีย์ลัด (คีย์ซ่อนบนจอสัมผัส) */
function key(text, code, go, off, cls = '') { const b = button(cls, go, el('span', '', text), code ? el('kbd', '', code) : null); b.disabled = !!off; return b; }
function bar(v) {
  const { s, g } = v, mine = s.side === 'pack', use = !mine && s.key ? useOf(g, s.key) : null, kg = s.key ? lootKg(s.key, s.n) : 0;
  const note = s.why || [kg ? T.kg(kg) : '', use?.why ?? '', s.key ? usedFor(g, s.key) : ''].filter(Boolean).join(' · ');
  const text = el('div', 'pl-text', el('b', '', s.key ? `${lootName(s.key)}${s.n > 1 ? ` × ${s.n}` : ''}` : ''), el('small', s.why ? 'why' : '', note));
  const acts = [mine ? key(T.put, '', () => v.put(s)) : key(T.take, 'F', () => v.take(s), !s.key, 'go'), mine ? null : key(use ? `${T.use} · ${use.label}` : T.use, 'R', () => v.use(), !use?.ok), key(T.all, 'A', v.all, !s.pieces.length), key(T.close, 'Esc', v.api.close)];
  return el('footer', 'pl-bar', s.key ? image(itemArt(s.key)) : null, text, el('div', 'pl-acts', ...acts.filter(Boolean)));
}

/** การกระทำของหน้านี้ : ทุกทาง (ปุ่ม คีย์ ลาก) ลงที่เดียวกัน */
function actions(v) {
  const { s, g, api } = v;
  const pick = (side, p) => Object.assign(s, { side, key: p?.key ?? null, n: p?.n ?? 0, x: p?.x, y: p?.y });
  const next = () => pick('ground', s.pieces[0]);
  /** หลังย้ายของ : บันทึก เล่นเสียง แล้ววาดใหม่ · พื้นว่าง = ปิดเอง */
  function done(r) {
    if (r.events.length) api.play(r.events);
    s.why = r.why ?? ''; sync(s);
    if (!s.pieces.length) { api.close(); return; }
    if (r.n || !s.key) next();
    v.draw();
  }
  v.pick = (side, p) => { s.why = ''; pick(side, p); v.draw(); };
  v.take = (p) => done(takeLoot(g, s.d, p.key, p.n));
  v.put = (p) => done(putBack(g, s.d, p.key, p.n));
  v.use = () => { if (s.side === 'ground' && s.key) done(useLoot(g, s.d, s.key)); };
  v.all = () => done(takeAll(g, s.d));
  v.move = (dir) => { const i = s.pieces.findIndex((p) => isPicked(s, 'ground', p)), n = s.pieces.length; if (n) v.pick('ground', s.pieces[(i + dir + n) % n]); };
  v.first = next;
}
const ARROWS = Object.freeze({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 });
function onKey(v, e) {
  if (!v.api.shown() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.timeStamp <= v.s.since) return;   // since : คีย์ที่กดเปิดหน้านี้ไม่นับเป็นกดเก็บ
  if (ARROWS[e.code]) { e.preventDefault(); v.move(ARROWS[e.code]); return; }
  const go = LOOT_KEYS[e.code];
  if (go === 'take') { if (v.s.side === 'ground' && v.s.key) v.take(v.s); } else if (go) v[go]();
}

/** api = { g, hud, play(events) } → open(กอง) */
export function createLoot({ g, hud, play }) {
  const s = { d: null, pieces: [], side: 'ground', key: null, n: 0, why: '', since: 0 }, v = { s, g, api: { play, close: hud.closePick, shown: () => hud.picking(LOOT_CARD) } };
  let box = null;
  actions(v);
  v.draw = () => box.replaceChildren(el('div', 'pl', el('div', 'pl-sides', groundSide(v), packSide(v)), bar(v)));
  hud.paint(LOOT_CARD, (ctx) => { box = ctx.box; v.draw(); });
  addEventListener('keydown', (e) => onKey(v, e));
  return (d) => {
    Object.assign(s, { d, pieces: layout(d), why: '', since: performance.now() }); v.first();
    hud.choose(d.name ?? T.ground, [], () => {}, LOOT_CARD);
  };
}
