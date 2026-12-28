// saveNotice.js — การ์ดบอกผู้เล่นเรื่องเซฟ (อ่านไม่ได้ / มาจากรุ่นใหม่กว่า) · รู้จักแค่ DOM · ใช้หน้าตา .card ของ index.html
import { SAVE_TEXT } from './configSave.js';

const make = (tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
export function showSaveNotice({ title, text }) {
  const card = make('div'), box = make('div'), ok = make('button', SAVE_TEXT.ok);
  card.className = 'card'; ok.dataset.close = ''; card.setAttribute('role', 'alertdialog'); card.setAttribute('aria-label', title);
  ok.addEventListener('click', () => card.remove());
  box.append(make('h1', title), make('p', text), ok); card.append(box); document.body.append(card);
}
