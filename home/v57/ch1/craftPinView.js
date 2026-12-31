// craftPinView.js — ของที่จดไว้ใต้เป้าหมายมุมซ้ายบน : รูปกับจำนวนที่มีต่อที่ต้องใช้ · อ่านจาก pinOf อย่างเดียว
import { itemArt } from '../itemArt.js';
import { BOOK_TEXT as T } from './configCraft.js';
import { pinOf } from './craftRules.js';

function item({ icon, name, have, n, ok }) {
  const d = document.createElement('span'), i = new Image();
  i.src = itemArt(icon); i.alt = name; d.title = name; d.className = ok ? 'ok' : ''; d.append(i, ok ? '✓' : `${have}/${n}`);
  return d;
}
/** → update() เรียกบ่อยได้ : วาดใหม่เมื่อของเปลี่ยน */
export function createCraftPin(m) {
  const box = document.createElement('div'), title = document.createElement('b'), list = document.createElement('div');
  let was = '';
  box.id = 'pin'; box.hidden = true; box.append(title, list); document.getElementById('quest').append(box);
  return () => {
    const pin = pinOf(m.g), now = JSON.stringify(pin);
    if (now === was) return;
    was = now; box.hidden = !pin;
    if (!pin) return;
    title.textContent = pin.ok ? T.pinReady(pin.name) : T.pinned(pin.name); list.replaceChildren(...pin.items.map(item));
  };
}
