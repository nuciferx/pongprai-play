// promptView.js — คำให้เลือกข้างของหลังกดหรือเดินถึง และชื่องานที่กำลังทำ : คอมมีคีย์นำหน้า · คอมขึ้นข้างจุดขาว · จอสัมผัสแตะคำ · ไม่มีกล่อง
import { el } from './dom.js';

const EDGE = 12, SIDE = 26, DOT = 20;   // SIDE DOT = คำอยู่ห่างข้างของ / ข้างจุดเมาส์
/** → { box, show(words, at, up) } · words = [{ key, text, go, stop }] · at = จุดในฉาก หรือ [x, y] บนจอ | null = ซ่อน */
export function createPrompt(v) {
  const box = el('div'); box.id = 'p-prompt'; box.hidden = true;
  let was = '', now = [];
  function draw(words) {
    box.replaceChildren(...words.map((w, i) => {
      const b = el('button', w.stop ? 'stop' : '', w.key ? el('kbd', '', w.key) : null, w.text ? el('span', '', w.text) : null); b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', () => now[i]?.go?.());
      return b;
    }));
  }
  function place(at, up) {
    const dot = Array.isArray(at), [x, y] = dot ? at : v.onScreen(at, up), side = dot ? DOT : SIDE, w = box.offsetWidth, h = box.offsetHeight, free = innerHeight * (dot ? 0.97 : 0.7);
    box.style.transform = `translate(${Math.round(Math.max(EDGE, Math.min(innerWidth - w - EDGE, x + side)))}px,${Math.round(Math.max(EDGE, Math.min(free - h, y - h / 2)))}px)`;
  }
  return { box, show(words, at, up = 0.45) {
    const on = !!at && words.length > 0, key = words.map((w) => `${w.key ?? ''}${w.text ?? ''}${w.stop ? 1 : 0}`).join('|');
    if (box.hidden === on) box.hidden = !on;
    if (!on) return;
    now = words;
    if (key !== was) { was = key; draw(words); }
    place(at, up);
  } };
}
