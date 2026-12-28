// promptView.js — คำสั้น ๆ ข้างของตรงหน้า : คอมมีคีย์นำหน้า · จอสัมผัสขึ้นเมื่อทำได้สองอย่าง (แตะคำเพื่อเลือก) · ไม่มีกล่อง
import { el } from './dom.js';

const EDGE = 12;
/** → { box, show(words, at, up) } · words = [{ key, text, go, stop }] · at = จุดในฉาก | null = ซ่อน */
export function createPrompt(v) {
  const box = el('div'); box.id = 'p-prompt'; box.hidden = true;
  let was = '', now = [];
  function draw(words) {
    box.replaceChildren(...words.map((w, i) => {
      const b = el('button', w.stop ? 'stop' : '', w.key ? el('kbd', '', w.key) : null, el('span', '', w.text)); b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', () => now[i]?.go?.());
      return b;
    }));
  }
  function place(at, up) {
    const [x, y] = v.onScreen(at, up), w = box.offsetWidth, h = box.offsetHeight, free = innerHeight * 0.7;
    box.style.transform = `translate(${Math.round(Math.max(EDGE, Math.min(innerWidth - w - EDGE, x + 26)))}px,${Math.round(Math.max(EDGE, Math.min(free - h, y - h / 2)))}px)`;
  }
  return { box, show(words, at, up = 0.45) {
    const on = !!at && words.length > 0, key = words.map((w) => `${w.key ?? ''}${w.text}${w.stop ? 1 : 0}`).join('|');
    if (box.hidden === on) box.hidden = !on;
    if (!on) return;
    now = words;
    if (key !== was) { was = key; draw(words); }
    place(at, up);
  } };
}
