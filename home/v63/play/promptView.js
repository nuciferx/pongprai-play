// promptView.js — คำให้เลือกข้างของหลังกดหรือเดินถึง และชื่องานที่กำลังทำ : คอมมีคีย์นำหน้า · รูปมือ = กด F กับของชิ้นนี้ได้ (คอม) · จอสัมผัสแตะคำ · ไม่มีกล่อง
import { el, image } from './dom.js';

const EDGE = 12, SIDE = 26;   // SIDE = คำอยู่ห่างข้างของ
/** → { box, show(words, at, up) } · words = [{ key, text, go, stop, hand }] · at = จุดในฉาก | null = ซ่อน */
export function createPrompt(v) {
  const box = el('div'); box.id = 'p-prompt'; box.hidden = true;
  let was = '', now = [];
  function draw(words) {
    box.replaceChildren(...words.map((w, i) => {
      const b = el('button', w.stop ? 'stop' : '', w.hand ? image('ui/hand.svg') : null, w.key ? el('kbd', '', w.key) : null, w.text ? el('span', '', w.text) : null); b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', () => now[i]?.go?.());
      return b;
    }));
  }
  function place(at, up) {
    const [x, y] = v.onScreen(at, up), w = box.offsetWidth, h = box.offsetHeight, free = innerHeight * 0.7;
    box.style.transform = `translate(${Math.round(Math.max(EDGE, Math.min(innerWidth - w - EDGE, x + SIDE)))}px,${Math.round(Math.max(EDGE, Math.min(free - h, y - h / 2)))}px)`;
  }
  return { box, show(words, at, up = 0.45) {
    const on = !!at && words.length > 0, key = words.map((w) => `${w.hand ? '+' : ''}${w.key ?? ''}${w.text ?? ''}${w.stop ? 1 : 0}`).join('|');
    if (box.hidden === on) box.hidden = !on;
    if (!on) return;
    now = words;
    if (key !== was) { was = key; draw(words); }
    place(at, up);
  } };
}
