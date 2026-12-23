// qualityView.js — หน้าตั้งค่า : ปุ่มเลือกคุณภาพภาพ สูง/กลาง/ต่ำ · กดแล้วเก็บทันที (มีผลเมื่อเปิดเกมใหม่)
import { QUALITY } from '../config.js';
import { autoQuality, chosenQuality, setQuality } from '../quality.js';

const TEXT = { title: 'คุณภาพภาพ', auto: 'ตามเครื่อง', autoNote: (n) => `ยังไม่ได้เลือก · เครื่องนี้ใช้ “${n}”`, saved: 'เก็บแล้ว · มีผลเมื่อเปิดเกมใหม่', fail: 'เก็บไม่ได้ (เบราว์เซอร์ปิดการเก็บข้อมูล)' };
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };

export function qualityView() {
  const note = make('p', { className: 'note' }), row = make('div', { className: 'quality' });
  const ids = [...QUALITY.order, null];
  const buttons = ids.map((id) => make('button', { textContent: id ? QUALITY[id].name : TEXT.auto }));
  const sync = (msg) => {
    const chosen = chosenQuality();
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(ids[i] === chosen)));
    note.textContent = msg ?? (chosen ? QUALITY[chosen].note : TEXT.autoNote(QUALITY[autoQuality()].name));
  };
  buttons.forEach((b, i) => b.addEventListener('click', () => sync(setQuality(ids[i]) ? TEXT.saved : TEXT.fail)));
  row.append(...buttons); sync();
  return make('section', { className: 'item quality-box' }, make('strong', { textContent: TEXT.title }), note, row);
}
