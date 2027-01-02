// packGrid.js — ตารางแบบต่อช่องบนจอ : แตะเลือก ลากไปวางช่องที่ต้องการ หมุนระหว่างลาก · รู้จักแค่ DOM · ใช้ทั้งหน้าเป้และหน้าเก็บของ
// หมุนระหว่างลาก : คีย์ R คลิกขวา หรือแตะด้วยอีกนิ้ว · ช่องเขียว = วางได้ แดง = วางไม่ได้
import { gridArt, itemArt } from '../itemArt.js';
import { el, image } from './dom.js';

const FAR = 8, TURN_KEY = 'KeyR', SIDE = 2;   // SIDE = ปุ่มขวาของเมาส์
const wide = (grid) => Number(grid.style.getPropertyValue('--w')), tall = (grid) => Number(grid.style.getPropertyValue('--h'));
const cell = (grid) => grid.getBoundingClientRect().width / wide(grid);

/** ชิ้นที่ลากอยู่เหนือตารางไหน ช่องไหน → { grid, x, y, w, h } | null · at = { left, top, w, h } มุมซ้ายบนของเงาบนจอ */
export function spotIn(node, at) {
  const grid = node?.closest?.('.pg-grid'); if (!grid) return null;
  const r = grid.getBoundingClientRect(), s = cell(grid), put = (v, most) => Math.max(0, Math.min(most, Math.round(v / s)));
  return { grid, x: put(at.left - r.left, wide(grid) - at.w), y: put(at.top - r.top, tall(grid) - at.h), w: at.w, h: at.h };
}
/** กรอบบอกช่องที่จะลง */
function createMark() {
  const box = el('div'); let was = null;
  return (hit) => {
    const s = hit?.spot; was?.classList.remove('over'); was = hit?.node ?? null; was?.classList.add('over');
    if (!s) { box.remove(); return; }
    box.className = hit.ok ? 'pg-mark' : 'pg-mark no'; box.style.gridColumn = `${s.x + 1} / span ${s.w}`; box.style.gridRow = `${s.y + 1} / span ${s.h}`;
    if (box.parentNode !== s.grid) s.grid.append(box);
  };
}
/** เงาของชิ้นที่ลาก : ขนาดเท่าของจริงในตาราง หมุนได้ · ไม่มี size (ช่องลัด) = รูปลอยเฉย ๆ */
function createGhost(key, size, grab) {
  const grid = document.querySelector('.card .pg-grid'), s = size && grid ? cell(grid) : 0, at = { w: size?.w ?? 1, h: size?.h ?? 1 };
  const box = s ? el('div', '', image(gridArt(key))) : image(itemArt(key)); let hold = [grab[0] * at.w * s, grab[1] * at.h * s];
  const dress = () => { box.className = !s ? 'pg-ghost' : at.h > at.w ? 'pg-lift pg-piece turn' : 'pg-lift pg-piece'; if (s) { box.style.width = `${at.w * s}px`; box.style.height = `${at.h * s}px`; } };
  dress(); document.body.append(box);
  return {
    turn() { if (!s || at.w === at.h) return; [at.w, at.h] = [at.h, at.w]; hold = [hold[1], hold[0]]; dress(); },
    move(x, y) { const left = s ? x - hold[0] : x, top = s ? y - hold[1] : y; box.style.left = `${left}px`; box.style.top = `${top}px`; return { left, top, ...at }; },
    remove: () => box.remove(),
  };
}
/** ลากชิ้นของ : on.over(โหนดใต้นิ้ว, เงา { left, top, w, h }) → { ok?, node?, spot?, … } | null · ปล่อยบนผลที่ ok ไม่เป็นเท็จ = on.drop(ผล) · ไม่ขยับ = on.pick() */
export function dragPiece(node, key, on, size = null) {
  const mark = createMark(); let drag = null;
  const aim = () => { const at = drag.ghost.move(...drag.at); drag.hit = on.over(document.elementFromPoint(...drag.at), at) ?? null; mark(drag.hit); };
  const turn = (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { drag.ghost.turn(); aim(); } };
  const onKey = (e) => { if (e.code === TURN_KEY) turn(e); }, onFinger = (e) => { if (e.pointerId !== drag.id) turn(e); }, hush = (e) => { e.preventDefault(); e.stopPropagation(); };
  const listen = (does) => { window[does]('keydown', onKey, true); window[does]('pointerdown', onFinger, true); window[does]('contextmenu', hush, true); };
  const stop = () => { const d = drag; drag = null; if (!d?.ghost) return d; d.ghost.remove(); listen('removeEventListener'); node.classList.remove('drag'); mark(null); return d; };
  const lift = () => {
    const r = node.getBoundingClientRect(), part = (v, from, len) => Math.max(0.05, Math.min(0.95, (v - from) / len));
    drag.ghost = createGhost(key, size, size?.placed ? [part(drag.from[0], r.left, r.width), part(drag.from[1], r.top, r.height)] : [0.5, 0.5]); listen('addEventListener'); node.classList.add('drag');
  };
  node.addEventListener('pointerdown', (e) => { if (e.button > 0 || drag) return; drag = { id: e.pointerId, from: [e.clientX, e.clientY], at: [e.clientX, e.clientY], ghost: null, hit: null }; node.setPointerCapture(e.pointerId); });
  node.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.at = [e.clientX, e.clientY];
    if (!drag.ghost && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) > FAR) lift();
    if (!drag.ghost) return;
    if (e.button === SIDE && e.buttons & SIDE) drag.ghost.turn();   // กดปุ่มขวาเพิ่มระหว่างลาก
    aim();
  });
  node.addEventListener('pointerup', (e) => { if (!drag || e.pointerId !== drag.id) return; const d = stop(); if (!d.ghost) on.pick(); else if (d.hit && d.hit.ok !== false) on.drop(d.hit); });
  for (const t of ['pointercancel', 'lostpointercapture']) node.addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) stop(); });
  node.addEventListener('keydown', (e) => { if (e.code !== 'Enter' && e.code !== 'Space') return; e.preventDefault(); if (!e.repeat) on.pick(); });
}
/** p = { key, n, x?, y?, w, h } · look = { name, picked } · on = { pick(), over(โหนด, เงา) → ผล | null, drop(ผล) } */
export function pieceOf(p, look, on) {
  const placed = p.x !== undefined, b = el('button', p.h > p.w ? 'pg-piece turn' : 'pg-piece', image(placed ? gridArt(p.key) : itemArt(p.key)), p.n > 1 ? el('small', '', String(p.n)) : null);
  b.type = 'button'; b.dataset.key = p.key; b.title = look.name; b.setAttribute('aria-label', p.n > 1 ? `${look.name} ${p.n}` : look.name); b.setAttribute('aria-pressed', String(!!look.picked));
  if (placed) { b.style.gridColumn = `${p.x + 1} / span ${p.w}`; b.style.gridRow = `${p.y + 1} / span ${p.h}`; }
  dragPiece(b, p.key, on, p.w ? { w: p.w, h: p.h, placed } : null);
  return b;
}
/** ผืนตาราง w × h พร้อมชิ้นของ */
export function gridOf(w, h, nodes) {
  const box = el('div', 'pg-grid', ...nodes); box.style.setProperty('--w', w); box.style.setProperty('--h', h);
  return box;
}
