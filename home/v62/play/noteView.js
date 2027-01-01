// noteView.js — บรรทัดลอยไม่มีกล่อง : เป้าหมายขึ้นตอนเปลี่ยนแล้วจาง ของที่จดไว้ และคำบอกเหนือวงแหวน
import { pinOf } from '../ch1/craftRules.js';
import { nextStep } from '../ch1/goalRules.js';
import { NOTE_MS } from './configPlay.js';
import { el } from './dom.js';

const pinText = (pin) => (pin ? `${pin.name} : ${pin.items.map((i) => `${i.name} ${i.ok ? '✓' : `${i.have}/${i.n}`}`).join('  ')}` : '');
export const goalText = (g) => { const q = nextStep(g); return q ? q.text + (q.max > 1 ? `  ${q.now}/${q.max}` : '') : ''; };
export const pinLine = (g) => pinText(pinOf(g));

/** → { goal, tip, idea(ข้อความ), tell(ข้อความ, ms), update(dt), why(ข้อความ) } */
export function createNotes(g) {
  const goal = el('div'), tip = el('div'), main = el('b'), sub = el('small');
  goal.id = 'p-goal'; tip.id = 'p-tip'; goal.setAttribute('role', 'status'); goal.append(main, sub); tip.hidden = true;
  let was = null, left = 0, extra = '', wait = 0, told = '', tellLeft = 0, reason = '';
  const wake = () => { left = NOTE_MS / 1000; goal.classList.add('on'); };
  function look() {
    const text = goalText(g), pin = pinLine(g), key = `${nextStep(g)?.id}|${pin}`;
    main.textContent = text; sub.textContent = extra || pin;
    if (key !== was) { was = key; if (text || pin) wake(); }
  }
  return {
    goal, tip, wake,
    idea(text) { extra = text; look(); wake(); },
    tell(text, ms) { told = text; tellLeft = ms / 1000; },
    why(text) { reason = text ?? ''; },
    update(dt) {
      if ((wait -= dt) <= 0) { wait = 0.4; look(); }
      if (left > 0 && (left -= dt) <= 0) { goal.classList.remove('on'); extra = ''; }
      if (tellLeft > 0 && (tellLeft -= dt) <= 0) told = '';
      const text = reason || told; if (tip.hidden === !!text) tip.hidden = !text;
      if (text && tip.textContent !== text) tip.textContent = text;
    },
  };
}
