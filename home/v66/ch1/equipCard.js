// equipCard.js — วาดหน้าตัวเรากับกระเป๋า : ช่องบนตัวรอบภาพตัวเรา มือสองข้าง และรายละเอียดช่องที่เลือก · รู้จักแค่ DOM
import { EQUIP_TEXT as T, HAND_ICON, HAND_ITEM, HAND_SLOT, slotIcon } from './configEquip.js';

const el = (tag, cls, ...kids) => { const d = document.createElement(tag); if (cls) d.className = cls; d.append(...kids.filter((k) => k !== null)); return d; };
/** รูปใน ui/ อยู่คู่กับโค้ด (บนเว็บอยู่ในโฟลเดอร์รุ่น) · icons/ อยู่ข้างหน้าเว็บ */
const image = (src) => { const i = new Image(); i.src = src.startsWith('ui/') ? new URL(`../${src}`, import.meta.url).href : src; i.alt = ''; return i; };
function button(cls, onTap, ...kids) { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', onTap); return b; }

/** ช่องหนึ่งช่องบนตัว */
function slotButton(c, { id, name, icon, text, state }) {
  const b = button(`eq-slot ${state}`, () => c.select(id), image(icon), el('span', '', el('small', '', name), el('b', '', text)));
  b.dataset.slot = id; b.setAttribute('aria-pressed', String(c.now === id));
  return b;
}
const column = (c, slots, side) => el('div', 'eq-col', ...slots.filter((s) => s.side === side).map((s) => slotButton(c, { ...s, icon: slotIcon(s.icon) })));
function handRow(c, hand, left) {
  const item = HAND_ITEM[hand.id], right = { id: HAND_SLOT.right, name: T.right, icon: item?.icon ?? HAND_ICON, text: item?.name ?? T.empty, state: item ? 'on' : 'empty' };
  return el('div', 'eq-hands', slotButton(c, right), slotButton(c, { id: HAND_SLOT.left, name: T.left, icon: left.id ? left.options.find((o) => o.on).icon : HAND_ICON, text: left.text ?? T.empty, state: left.id ? 'on' : 'empty' }));   // ตัวหันหน้าเข้าหาเรา มือขวาจึงอยู่ซ้ายจอ
}

/* ---------- รายละเอียดของช่องที่เลือก ---------- */
function pieceRow(c, p) {
  const go = button('eq-go', () => c.toggle(p.id), p.on ? T.take : T.wear); go.disabled = p.blocked; go.dataset.go = p.id;
  return el('div', 'eq-piece', el('b', '', p.name), el('small', '', p.blocked ? T.needPack : p.held ? T.inHand : p.on ? T.on : T.off), go);
}
function handOption(c, o, pick = c.hold) {
  const b = button('eq-pick', () => pick(o.id), image(o.icon ?? HAND_ICON), o.name); b.setAttribute('aria-pressed', String(o.on)); b.dataset.go = o.id ?? 'none';
  return b;
}
/** เลือกสีของเป้ใบที่สะพาย */
const toneRow = (c, tones) => (tones.length ? el('div', 'eq-picks', el('small', '', T.tone), ...tones.map((t) => handOption(c, { ...t, icon: slotIcon(t.icon) }, c.tone))) : null);
function rightDetail(c, { options, later }) {
  const notes = [options.length ? T.rightNote : T.noHand, ...(later.length ? [T.field(later.join(' '))] : [])];
  return [options.length ? el('div', 'eq-picks', ...options.map((o) => handOption(c, o))) : null, ...notes.map((t) => el('p', '', t))];
}
const leftDetail = (c, { options, note }) => [options.length ? el('div', 'eq-picks', ...options.map((o) => handOption(c, o, c.holdLeft))) : null, el('p', '', note)];
function detail(c, { slots, hand, left, warmth }) {
  if (c.now === HAND_SLOT.right) return rightDetail(c, hand);
  if (c.now === HAND_SLOT.left) return leftDetail(c, left);
  const slot = slots.find((s) => s.id === c.now);
  if (slot.cloth) return [...slot.pieces.map((p) => pieceRow(c, p)), el('p', '', warmth)];
  return slot.pieces.length ? [...slot.pieces.map((p) => pieceRow(c, p)), toneRow(c, slot.tones)] : [el('p', '', slot.body ? T.fixed : T.noItem)];
}

/** ตัววาดให้ hud.paint · read() → { slots, hand, left } · toggle(ชิ้น) tone(ใบสีอื่น) hold(ของ | null) holdLeft(ของมือซ้าย | null) แล้วหน้าจอวาดใหม่ · ของในกระเป๋าอยู่ในห่อผ้า (play/bundleView.js) */
export function createEquipCard({ figure, read, toggle, tone, hold, holdLeft }) {
  const c = { now: HAND_SLOT.right };
  return ({ box }) => {
    const me = el('div', 'eq-me'), card = el('div', 'eq', me);
    /** focus = ปุ่มที่ต้องอยู่ใต้นิ้วต่อหลังวาดใหม่ */
    function draw(focus) {
      const now = read(), info = el('div', 'eq-info', ...detail(c, now).filter(Boolean));
      me.replaceChildren(el('div', 'eq-body', column(c, now.slots, 'left'), figure.canvas, column(c, now.slots, 'right')), handRow(c, now.hand, now.left), info);
      if (focus) me.querySelector(focus)?.focus({ preventScroll: true });
    }
    c.select = (id) => { c.now = id; draw(`[data-slot=${id}]`); };
    c.toggle = (id) => { toggle(id); draw(`[data-go=${id}]`); };
    c.tone = (id) => { tone(id); draw(`[data-go=${id}]`); };
    c.hold = (id) => { hold(id); draw(`[data-go=${id ?? 'none'}]`); };
    c.holdLeft = (id) => { holdLeft(id); draw(`[data-go=${id ?? 'none'}]`); };
    box.replaceChildren(card); draw();
  };
}
