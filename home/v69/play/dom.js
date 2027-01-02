// dom.js — ตัวช่วยสร้างชิ้นหน้าจอของ play/ · รู้จักแค่ DOM
export const el = (tag, cls, ...kids) => { const d = document.createElement(tag); if (cls) d.className = cls; d.append(...kids.filter((k) => k != null)); return d; };
/** รูปใน ui/ อยู่คู่กับโค้ด (บนเว็บอยู่ในโฟลเดอร์รุ่น) · icons/ อยู่ข้างหน้าเว็บ */
export const srcOf = (path) => (path.startsWith('ui/') ? new URL(`../${path}`, import.meta.url).href : path);
export function image(path, name = '') { const i = new Image(); i.src = srcOf(path); i.alt = name; i.draggable = false; return i; }
export function button(cls, onTap, ...kids) { const b = el('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', onTap); return b; }
/** svg จากข้อความ → ตัว <svg> · ข้างในเป็นค่าคงที่ของเกมเท่านั้น ไม่มีข้อความจากผู้เล่น */
export function svg(id, box, body) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = id; s.setAttribute('viewBox', box); s.innerHTML = body;
  return s;
}
export const attrs = (node, map) => { for (const [k, v] of Object.entries(map)) node.setAttribute(k, v); };
