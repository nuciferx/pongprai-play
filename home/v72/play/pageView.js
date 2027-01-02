// pageView.js — กรอบร่วมของหน้าเป้กับหน้าทำของ : แถบสลับหน้าด้านบน ฝั่งซ้าย ฝั่งขวา และแถบล่าง ตรงกลางเห็นตัวเรา · รู้จักแค่ DOM
import { button, el, image } from './dom.js';
import { PAGES, PAGE_TEXT as T } from './configPack.js';

/** pages = { bag(), craft(), me(), map() | null } · now = หน้าที่เปิดอยู่ */
function tabs(now, pages, close) {
  const list = PAGES.filter(({ id }) => pages[id]).map(({ id, name, icon, key }) => {
    const b = button('pk-tab', () => { if (id !== now) pages[id](); }, image(icon), el('span', '', name), el('kbd', '', key));
    b.setAttribute('aria-pressed', String(id === now));
    return b;
  });
  const shut = button('pk-close', close, '✕'); shut.setAttribute('aria-label', T.close);
  return el('nav', 'pk-tabs', ...list, shut);
}
/** parts = ชิ้นหน้าจอตามลำดับ (แต่ละชิ้นมีชั้น CSS บอกที่ของมัน : ui/pack.css) */
export const page = (now, pages, close, ...parts) => el('div', `pk pk-${now}`, tabs(now, pages, close), ...parts);
/** ปุ่มพร้อมคีย์ลัด (คีย์ซ่อนบนจอสัมผัส) */
export function keyButton(text, code, go, { off = false, cls = '' } = {}) {
  const b = button(cls, go, el('span', '', text), code ? el('kbd', '', code) : null); b.disabled = off;
  return b;
}
