// mapView.js — กางแผนที่กระดาษ : ที่ที่รู้จัก ทางเดิน ค่ายของเรา และหมุดบอกว่าเราอยู่ตรงไหน
import { MAP_REGIONS } from '../ch1/configGuide.js';
import { button, el, svg } from './dom.js';
import { paperOf } from './mapRules.js';
import { CAMPFIRE } from '../ch1/configBody.js';

const T = Object.freeze({ fold: 'พับเก็บ', here: 'คุณอยู่ที่นี่' }), INK = '#6b4d2b';
const SHEET = 'M58 39L321 26L544 39L780 26L1040 42L1031 563L790 582L549 569L322 584L61 566Z';
const PINE = `<path d="M0 4V-10M-9 -1L0 -25L9 -1Z" fill="#687044" stroke="${INK}" stroke-width="1.4"/>`;
const label = (x, y, t, size, fill = '#4a331c') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${t}</text>`;
const pines = [[130, 135, 9], [385, 130, 7], [150, 430, 9], [395, 420, 7], [585, 110, 5], [600, 420, 5]].map(([x, y, n]) => Array.from({ length: n }, (_, i) => `<g transform="translate(${x + i * 41 % 105} ${y + i * 29 % 62}) scale(${0.55 + i % 5 * 0.12})">${PINE}</g>`).join('')).join('');
const region = ([id, r]) => { const [x, y, w, h] = r.box; return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${id === 'market' ? '#c99b5a55' : '#ffffff12'}" stroke="${INK}" stroke-width="${id === 'market' ? 4 : 1.6}" stroke-dasharray="${id === 'market' ? '' : '9 7'}"/>${label(x + w / 2, y - 12, r.name, 24)}`; };
const LAND = `<defs><linearGradient id="p-sheet"><stop stop-color="#c49b5e"/><stop offset=".27" stop-color="#f2db9c"/><stop offset=".52" stop-color="#dfbd7b"/><stop offset=".78" stop-color="#f5dca0"/><stop offset="1" stop-color="#c7a163"/></linearGradient></defs>
  <path d="${SHEET}" fill="#21190966" transform="translate(6 10)"/><path d="${SHEET}" fill="url(#p-sheet)" stroke="${INK}" stroke-width="3"/>
  <path d="M321 26L322 584M544 39L549 569M780 26L790 582" stroke="#86633944" stroke-width="3"/>
  <path d="M322 105Q305 200 330 300T318 505" fill="none" stroke="#649895" stroke-width="13" opacity=".8"/>${pines}
  <path d="M112 305H790Q850 300 975 300" fill="none" stroke="#94683b" stroke-width="5" stroke-dasharray="14 9"/>${Object.entries(MAP_REGIONS).map(region).join('')}`;
const mark = ({ at: [x, y], name }) => `<circle cx="${x}" cy="${y}" r="5" fill="${INK}"/>${label(x, y + 22, name, 16)}`;
const camp = ({ at: [x, y], kind }) => (kind === CAMPFIRE ? `<path d="M${x} ${y - 14}q11 11 0 20q-11 -9 0 -20Z" fill="#d9662b" stroke="${INK}"/>` : `<rect x="${x - 10}" y="${y - 5}" width="20" height="11" rx="4" fill="#9aa04a" stroke="${INK}"/>`);
const pin = ([x, y]) => `<g class="here" transform="translate(${x} ${y})"><path d="M0 0C-16 -20 -13 -38 0 -38S16 -20 0 0Z" fill="#c8402d" stroke="#fff3cc" stroke-width="2"/><circle cy="-25" r="5" fill="#fff3cc"/>${label(0, -48, T.here, 20, '#9c2415')}</g>`;

/** read() → { g, where, at } → ตัววาดให้ hud.paint */
export const createMap = (read) => ({ box, close }) => {
  const { g, where, at } = read(), { me, marks, camps } = paperOf(g, where, at);
  box.replaceChildren(el('div', 'pm', svg('p-paper', '40 10 1020 590', LAND + marks.map(mark).join('') + camps.map(camp).join('') + (me ? pin(me) : '')), button('pb-strap', close, T.fold)));
};
