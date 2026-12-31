// dialView.js — มุมขวาบน : อาทิตย์กับจันทร์โคจรตามเวลา ไอคอนหนาวกลางวงตอนหนาวจริง · กลางบน : เข็มทิศ (มีของแล้วเท่านั้น)
import { coldTime } from '../ch1/bodyRules.js';
import { hasTool } from '../ch1/mode.js';
import { COMPASS } from '../ch1/configGuide.js';
import { PLAY_TEXT as T } from './configPlay.js';
import { needleDeg, orbitAt } from './dayRules.js';
import { attrs, svg } from './dom.js';

const R = 36, around = (n, f) => Array.from({ length: n }, (_, i) => f(i * 360 / n)).join('');
const SUN = `<g class="sun"><circle r="8" fill="#ffd25e"/>${around(8, (a) => `<path d="M0 -11V-15" stroke="#ffda72" stroke-width="2" stroke-linecap="round" transform="rotate(${a})"/>`)}</g>`;
const MOON = '<path class="moon" d="M5 -13A14 14 0 1 0 13 7A14 14 0 0 1 5 -13" fill="#e6f4ff"/>';
const COLD = `<g class="cold" transform="scale(.75)" stroke="#a6e9ff" stroke-width="3" stroke-linecap="round" fill="none" visibility="hidden">${around(6, (a) => `<path d="M0 0V-21M-6 -15L0 -10L6 -15" transform="rotate(${a})"/>`)}</g>`;
const ARCS = '<path class="arcs" d="M-17 -31.73A36 36 0 0 0 -17 31.73M17 -31.73A36 36 0 0 1 17 31.73" fill="none" stroke="#fff5d7d9" stroke-width="2"/>';
const TICKS = around(16, (a) => `<path d="M0 -27V-${a % 90 ? 24 : 21}" stroke="#fff3cc" stroke-width="${a % 90 ? 1 : 2}" transform="rotate(${a})"/>`);
const NEEDLE = `<g class="turn">${TICKS}<path d="M0 -19L6 0H-6Z" fill="#ff7957"/><path d="M0 19L6 0H-6Z" fill="#fff3cc"/><text y="-31" font-size="13">${T.north}</text></g>`;
const move = ([x, y]) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`;

export function createDial(g) {
  const box = svg('p-orbit', '-54 -54 108 108', ARCS + SUN + MOON + COLD), part = (c) => box.querySelector(`.${c}`), [arcs, sun, moon, cold] = ['arcs', 'sun', 'moon', 'cold'].map(part);
  let was = null, chill = null;
  return { box, update() {
    const at = Math.round(g.min * 2) / 2, now = coldTime(g.min);
    if (at !== was) { was = at; const o = orbitAt(at, R); attrs(sun, { transform: move(o.sun) }); attrs(moon, { transform: move(o.moon) }); attrs(arcs, { transform: `rotate(${o.turn})` }); }
    if (now !== chill) { chill = now; attrs(cold, { visibility: now ? 'visible' : 'hidden' }); }
  } };
}
export function createCompass(g, cam) {
  const box = svg('p-compass', '-46 -46 92 92', `<circle r="27" fill="#14211666" stroke="#fff3cc88"/>${NEEDLE}`), turn = box.querySelector('.turn');
  let was = null;
  box.toggleAttribute('hidden', true);
  return { box, update() {
    const own = hasTool(g, COMPASS), deg = Math.round(needleDeg(cam.yaw));
    if (box.hasAttribute('hidden') === own) box.toggleAttribute('hidden', !own);
    if (own && deg !== was) { was = deg; attrs(turn, { transform: `rotate(${deg})` }); }
  } };
}
