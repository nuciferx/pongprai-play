// ringsView.js — วงแหวนร่างกาย 4 วงล่างกลาง ลูกศรแนวโน้ม และขีดเพดานแรง · ไม่มีตัวเลขบนจอ
import { clockOf } from '../ch1/bodyRules.js';
import { capOf } from '../vitals.js';
import { FULL, RINGS as R, TREND } from './configPlay.js';
import { attrs, srcOf, svg } from './dom.js';
import { createTrend } from './trendRules.js';

const HALF = R.gap / 2, WIDE = R.gap * R.list.length;
const ring = ([id, name], i) => `<g data-k="${id}" role="img" transform="translate(${HALF + i * R.gap} 48)">
  <circle r="${R.r}" fill="#18221755" stroke="#fffee14d" stroke-width="4"/>
  <circle class="lv" r="${R.r}" fill="none" stroke-width="4" stroke-linecap="round" pathLength="100" transform="rotate(-90)"/>
  <path class="cap" d="M0 -15V-26" stroke="#fff" stroke-width="3" visibility="hidden"/>
  <image href="${srcOf(`ui/hudicon/${id}.png`)}" x="-14" y="-14" width="28" height="28"/>
  <text class="way" y="-29" font-size="12"></text><text y="41" font-size="16">${name}</text></g>`;
const colorOf = (value, tone) => R.warn.find(([under]) => value < under)?.[1] ?? tone;

/** → { box, update() } เรียกทุกเฟรมได้ : แตะ DOM เฉพาะค่าที่เปลี่ยนจนเห็น */
export function createRings(g) {
  const box = svg('p-rings', `0 0 ${WIDE} 96`, R.list.map(ring).join('')), trend = createTrend(TREND);
  const cells = R.list.map(([id, name, tone]) => { const n = box.querySelector(`[data-k=${id}]`); return { id, name, tone, n, lv: n.querySelector('.lv'), way: n.querySelector('.way'), cap: n.querySelector('.cap'), was: '' }; });
  function draw(c, value, cap, hours) {
    const way = trend.update(c.id, value, hours), show = way > 0 && value >= Math.min(cap, 100) * FULL / 100 ? 0 : way;
    const shown = Math.max(0, Math.min(100, value)), key = `${shown.toFixed(1)}|${Math.round(cap)}|${show}`;
    if (key === c.was) return;
    c.was = key;
    const color = colorOf(shown, c.tone);
    attrs(c.lv, { stroke: color, 'stroke-dasharray': `${shown.toFixed(1)} 100`, visibility: shown < 0.5 ? 'hidden' : 'visible' });
    attrs(c.way, { fill: show > 0 ? R.up : color }); c.way.textContent = R.arrow[show];
    attrs(c.cap, { visibility: cap < 99.5 ? 'visible' : 'hidden', transform: `rotate(${(cap * 3.6).toFixed(0)})` });
    attrs(c.n, { 'aria-label': `${c.name} ${Math.round(shown)}` }); c.n.classList.toggle('low', shown < R.warn[0][0]);
  }
  return { box, update() {
    const hours = clockOf(g) / 60, cap = capOf(g);
    for (const c of cells) draw(c, g.vit[c.id], c.id === 'energy' ? cap : 100, hours);
  } };
}
