// promptView.js — ดาวกระพริบบนของ (มีปุ่ม E เมื่อถึงตัว) และคำให้เลือกหลังกด : คอมมีคีย์นำหน้า · จอสัมผัสแตะคำ · ไม่มีกล่อง
import { el } from './dom.js';

const EDGE = 12;
/** → { box, show(words, at, up) } · words = [{ key, text, go, stop, star }] · at = จุดในฉาก | null = ซ่อน */
export function createPrompt(v) {
  const box = el('div'); box.id = 'p-prompt'; box.hidden = true;
  let was = '', now = [];
  function draw(words) {
    box.replaceChildren(...words.map((w, i) => {
      const b = el('button', [w.stop ? 'stop' : '', w.star ? 'star' : ''].join(' ').trim(), w.star ? el('i', 'p-star') : null, w.key ? el('kbd', '', w.key) : null, w.text ? el('span', '', w.text) : null); b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', () => now[i]?.go?.());
      return b;
    }));
  }
  function place(at, up, star) {
    const [x0, y] = v.onScreen(at, up), x = star ? x0 - 26 - 18 : x0, w = box.offsetWidth, h = box.offsetHeight, free = innerHeight * (star ? 0.88 : 0.7);
    box.style.transform = `translate(${Math.round(Math.max(EDGE, Math.min(innerWidth - w - EDGE, x + 26)))}px,${Math.round(Math.max(EDGE, Math.min(free - h, y - h / 2)))}px)`;
  }
  return { box, show(words, at, up = 0.45) {
    const on = !!at && words.length > 0, key = words.map((w) => `${w.key ?? ''}${w.text ?? ''}${w.star ? '*' : ''}${w.stop ? 1 : 0}`).join('|');
    if (box.hidden === on) box.hidden = !on;
    if (!on) return;
    now = words;
    if (key !== was) { was = key; draw(words); }
    place(at, up, words[0].star);
  } };
}
