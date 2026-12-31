// ringsView.js — วงแหวนร่างกาย 4 วงล่างกลาง ลูกศรแนวโน้ม และขีดเพดานแรง · ไม่มีตัวเลขบนจอ · ชื่อกับคำอธิบายโผล่ตอนชี้หรือแตะเท่านั้น
import { clockOf } from '../ch1/bodyRules.js';
import { capOf } from '../vitals.js';
import { FULL, RINGS as R, TREND } from './configPlay.js';
import { attrs, svg } from './dom.js';
import { RING_ICON } from './ringIcons.js';
import { createTrend } from './trendRules.js';

const HALF = R.gap / 2, WIDE = R.gap * R.list.length;
const ring = ([id, name], i) => `<g data-k="${id}" role="img" transform="translate(${HALF + i * R.gap} 48)">
  <circle r="${R.r}" fill="#18221755" stroke="#fffee14d" stroke-width="4"/>
  <circle class="lv" r="${R.r}" fill="none" stroke-width="4" stroke-linecap="round" pathLength="100" transform="rotate(-90)"/>
  <path class="cap" d="M0 -15V-26" stroke="#fff" stroke-width="3" visibility="hidden"/>
  <g class="pic" color="${R.tone}" transform="translate(-11 -11.5) scale(.92)">${RING_ICON[id]}</g>
  <text class="way" y="-29" font-size="12"></text></g>`;
/** คำอธิบายเหนือวง : ชี้ = โผล่ · แตะ = โผล่แล้วหายเอง */
function hints(box) {
  const tip = document.createElementNS(box.namespaceURI, 'g'); let timer = 0;
  attrs(tip, { class: 'hint', visibility: 'hidden' }); tip.innerHTML = '<text y="-14" font-size="17" font-weight="700"></text><text y="5" font-size="14"></text>'; box.append(tip);
  const [name, note] = tip.children, hide = () => { clearTimeout(timer); attrs(tip, { visibility: 'hidden' }); };
  for (const [id, title, about] of R.list) {
    const cell = box.querySelector(`[data-k=${id}]`), show = () => { clearTimeout(timer); name.textContent = title; note.textContent = about; attrs(tip, { visibility: 'visible', transform: `translate(${WIDE / 2} 0)` }); };
    cell.addEventListener('pointerenter', (e) => { show(); if (e.pointerType !== 'mouse') timer = setTimeout(hide, R.peek); });
    cell.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  }
}
const colorOf = (value) => R.warn.find(([under]) => value < under)?.[1] ?? R.tone;

/** → { box, update() } เรียกทุกเฟรมได้ : แตะ DOM เฉพาะค่าที่เปลี่ยนจนเห็น */
export function createRings(g) {
  const box = svg('p-rings', `0 0 ${WIDE} 96`, R.list.map(ring).join('')), trend = createTrend(TREND);
  const cells = R.list.map(([id, name]) => { const n = box.querySelector(`[data-k=${id}]`); return { id, name, n, pic: n.querySelector('.pic'), lv: n.querySelector('.lv'), way: n.querySelector('.way'), cap: n.querySelector('.cap'), was: '' }; });
  hints(box);
  function draw(c, value, cap, hours) {
    const way = trend.update(c.id, value, hours), show = way > 0 && value >= Math.min(cap, 100) * FULL / 100 ? 0 : way;
    const shown = Math.max(0, Math.min(100, value)), key = `${shown.toFixed(1)}|${Math.round(cap)}|${show}`;
    if (key === c.was) return;
    c.was = key;
    const color = colorOf(shown);
    attrs(c.lv, { stroke: color, 'stroke-dasharray': `${shown.toFixed(1)} 100`, visibility: shown < 0.5 ? 'hidden' : 'visible' });
    attrs(c.pic, { color });
    attrs(c.way, { fill: show > 0 ? R.up : color }); c.way.textContent = R.arrow[show];
    attrs(c.cap, { visibility: cap < 99.5 ? 'visible' : 'hidden', transform: `rotate(${(cap * 3.6).toFixed(0)})` });
    attrs(c.n, { 'aria-label': `${c.name} ${Math.round(shown)}` }); c.n.classList.toggle('low', shown < R.warn[0][0]);
  }
  return { box, update() {
    const hours = clockOf(g) / 60, cap = capOf(g);
    for (const c of cells) draw(c, g.vit[c.id], c.id === 'energy' ? cap : 100, hours);
  } };
}
