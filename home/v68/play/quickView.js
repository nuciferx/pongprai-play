// quickView.js — แถบช่องลัด : แถวตั้งขอบซ้ายของจอเล่น และแถวเดียวกันในหน้าเป้ (ลากของมาใส่) · กติกาอยู่ใน quickRules.js
import { HAND_ITEM } from '../ch1/configEquip.js';
import { eatRows } from '../ch1/eatRules.js';
import { handsOf } from '../ch1/huntRules.js';
import { itemArt } from '../itemArt.js';
import { eat } from '../vitals.js';
import { BUNDLE_TEXT as B } from './configBundle.js';
import { PLAY_TEXT as T } from './configPlay.js';
import { nameOf } from './bundleRules.js';
import { el, image } from './dom.js';
import { dragPiece } from './packGrid.js';
import { QUICK, USE, countOf, putSlot, slotsOf, useOf } from './quickRules.js';
import { toggleTorch } from './wheelItems.js';

const artOf = (id) => HAND_ITEM[id]?.icon ?? itemArt(id), each = (f) => Array.from({ length: QUICK }, (_, i) => f(i));

/** กดช่อง i : ถือหรือใช้ของในช่อง · กดช่องที่ถืออยู่ซ้ำ = มือเปล่า */
function press(m, ui, i) {
  const { g, hud, hero } = m, id = slotsOf(g)[i];
  if (m.shut() || m.place?.active()) return;
  if (!id) return hud.say(T.slotEmpty);
  if (!countOf(g, id)) return hud.say(T.slotGone(nameOf(id)));
  const use = useOf(id);
  if (use === USE.hold) { if (ui.hand.list().includes(id)) ui.hand.pick(id, true); else hud.say(T.fieldOnly(nameOf(id))); return; }
  if (use === USE.map) return ui.openMap();
  if (hero.busy) return hud.say(T.busy);
  if (use === USE.torch) return toggleTorch(m);
  if (use === USE.heal) return m.wound ? m.wound.treat() : hud.say(T.noWound);
  const food = eatRows(g).find((r) => r.id === id);
  if (food?.ok) m.play(eat(g, id), hero.at); else hud.say(food?.sub ?? T.noFood);
}

/** แถบบนจอเล่น → { box, press(i), update() } */
export function createQuick(m, ui) {
  const box = el('div'); box.id = 'p-quick';
  const cells = each((i) => {
    const pic = new Image(), n = el('small'), b = el('button', 'q-slot', pic, n, el('kbd', '', String(i + 1)));
    b.type = 'button'; b.tabIndex = -1; pic.alt = ''; pic.draggable = false; pic.hidden = true;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(m, ui, i); }); box.append(b);
    return { b, pic, n, was: '' };
  });
  function draw(c, id) {
    const n = id ? countOf(m.g, id) : 0, on = !!id && ui.hand.held() === id, here = !id || useOf(id) !== USE.hold || ui.hand.list().includes(id), key = `${id}|${n}|${on}|${here}`;
    if (key === c.was) return;
    c.was = key; c.pic.hidden = !id; if (id) c.pic.src = image(artOf(id)).src;
    c.n.textContent = n > 1 ? String(n) : ''; c.b.setAttribute('aria-label', id ? nameOf(id) : T.slotEmpty);
    c.b.classList.toggle('on', on); c.b.classList.toggle('none', !!id && (!n || !here));
  }
  return { box, press: (i) => press(m, ui, i), update() { const s = slotsOf(m.g); cells.forEach((c, i) => draw(c, s[i])); } };
}

/** แถวช่องลัดในหน้าเป้ : ลากของมาใส่ ลากสลับ ลากกลับลงเป้ = เอาออก · แตะของแล้วแตะช่องก็ได้ · picked() = ของที่เลือกอยู่ */
export function quickRow(g, { picked, pick, done, say }) {
  const slots = slotsOf(g), place = (i, id) => { if (putSlot(g, i, id)) done(); else say(B.noSlot(nameOf(id))); };
  const tap = (i, id) => { const now = picked(); if (now && now !== id) place(i, now); else if (id) pick(id); };
  return el('div', 'pb-quick', ...each((i) => {
    const id = slots[i], n = id ? countOf(g, id) : 0, b = el('button', n ? 'q-slot' : 'q-slot none', id ? image(artOf(id)) : null, n > 1 ? el('small', '', String(n)) : null, el('kbd', '', String(i + 1)));
    b.type = 'button'; b.dataset.slot = i; b.setAttribute('aria-label', B.slot(i + 1, id ? nameOf(id) : ''));
    const over = (node) => { const s = node?.closest?.('.q-slot'), bag = node?.closest?.('[data-side=pack]'); return s && s !== b ? { node: s, to: Number(s.dataset.slot) } : bag ? { node: bag, to: null } : null; };
    if (id) dragPiece(b, id, { pick: () => tap(i, id), over, drop: (hit) => { if (hit.to === null) putSlot(g, i, null); else putSlot(g, hit.to, id); done(); } });
    else b.addEventListener('click', () => tap(i, null));
    return b;
  }));
}
/** ช่องลัดใต้นิ้วตอนลากของจากเป้ → { node, slot } | null */
export const slotUnder = (node) => { const s = node?.closest?.('.pb-quick .q-slot'); return s ? { node: s, slot: Number(s.dataset.slot) } : null; };
