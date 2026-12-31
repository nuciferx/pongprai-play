// packGrid.js — ตารางแบบต่อช่องบนจอ : ชิ้นของกินหลายช่อง แตะเลือก ลากไปปล่อยที่อื่นได้ · รู้จักแค่ DOM · ใช้ทั้งหน้าเป้และหน้าเก็บของ
import { TOOL_KEY, WEAR_KEY } from './configPack.js';
import { el, image } from './dom.js';

const FAR = 8;
const PICTURE = Object.freeze({ [`${WEAR_KEY}jeans`]: 'trousers', [`${WEAR_KEY}cap`]: 'hat', [`${TOOL_KEY}sleepbag`]: 'bedroll' });
export const iconOf = (key) => (key.includes(':') ? `ui/eq/${PICTURE[key] ?? 'coat'}.svg` : `icons/${key}.png`);

/** ลากชิ้นของ : เงาตามนิ้ว · ปล่อยบนที่ที่ on.over(จุดปล่อย) ยอมรับ = on.drop(ผลนั้น) · ไม่ขยับ = on.pick() */
function drag(node, key, on) {
  let start = null, ghost = null, over = null;
  const aim = (hit) => { if (over?.node === hit?.node) return; over?.node.classList.remove('over'); over = hit; over?.node.classList.add('over'); };
  const drop = () => { ghost?.remove(); ghost = start = null; node.classList.remove('drag'); aim(null); };
  const lift = () => { ghost = image(iconOf(key)); ghost.className = 'pg-ghost'; document.body.append(ghost); node.classList.add('drag'); };
  node.addEventListener('pointerdown', (e) => { if (e.button > 0 || start) return; start = [e.clientX, e.clientY]; node.setPointerCapture(e.pointerId); });
  node.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (!ghost && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > FAR) lift();
    if (!ghost) return;
    ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`; aim(on.over(document.elementFromPoint(e.clientX, e.clientY)) ?? null);
  });
  node.addEventListener('pointerup', () => { if (!start) return; const hit = over, moved = !!ghost; drop(); if (hit) on.drop(hit); else if (!moved) on.pick(); });
  for (const t of ['pointercancel', 'lostpointercapture']) node.addEventListener(t, drop);
  node.addEventListener('keydown', (e) => { if (e.code !== 'Enter' && e.code !== 'Space') return; e.preventDefault(); if (!e.repeat) on.pick(); });
}
/** p = { key, n, x?, y?, w, h } · look = { name, picked } · on = { pick(), over(โหนด) → { node, … } | null, drop(ผล) } */
export function pieceOf(p, look, on) {
  const b = el('button', 'pg-piece', image(iconOf(p.key)), p.n > 1 ? el('small', '', String(p.n)) : null);
  b.type = 'button'; b.dataset.key = p.key; b.title = look.name; b.setAttribute('aria-label', p.n > 1 ? `${look.name} ${p.n}` : look.name); b.setAttribute('aria-pressed', String(!!look.picked));
  if (p.x !== undefined) { b.style.gridColumn = `${p.x + 1} / span ${p.w}`; b.style.gridRow = `${p.y + 1} / span ${p.h}`; }
  drag(b, p.key, on);
  return b;
}
/** ผืนตาราง w × h พร้อมชิ้นของ */
export function gridOf(w, h, nodes) {
  const box = el('div', 'pg-grid', ...nodes); box.style.setProperty('--w', w); box.style.setProperty('--h', h);
  return box;
}
