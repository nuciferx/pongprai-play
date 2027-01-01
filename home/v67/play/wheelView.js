// wheelView.js — วงเลือกกลางจอ : กด Space ค้าง ขยับเมาส์ไปทางช่องที่ต้องการ ปล่อย = ทำ · ช่องที่มีหลายอย่างเปิดเป็นวงใหม่แทนที่เดิม · มือถือแตะปุ่มวงแล้วแตะเลือก
// เมาส์นับจากจุดที่เริ่มกด ไม่ต้องลากมากลางจอก่อน · คลิกซ้ายเลือก คลิกขวาย้อนกลับ
import { onLost } from '../inputGuard.js';
import { PLAY_TEXT as T, WHEEL as W } from './configPlay.js';
import { el, srcOf, svg } from './dom.js';
import { nudge, pickAt, polar, segment, slotsOf } from './wheelRules.js';

const TINT = Object.freeze({ plain: ['#1c1a14b8', '#e4cd9266', 1], on: ['#36534ad0', '#ffe4a0aa', 1.2], picked: ['#7a5328e6', '#ffde82', 2.4] });
const text = (y, t, size, fill, more = '') => `<text y="${y}" font-size="${size}" fill="${fill}" ${more}>${t}</text>`;
function tile(i, n, it, picked) {
  const step = 360 / slotsOf(n), [x, y] = polar(i * step, (W.ring + W.outer) / 2), [fill, line, wide] = TINT[picked ? 'picked' : it.on ? 'on' : 'plain'], k = n > W.many ? 0.8 : 1;
  const count = it.n ? `<text x="19" y="-16" font-size="14" fill="#ffe4a0">${it.n}</text>` : '', name = text(25, it.text, [...it.text].length > W.long ? 11 : 13.5, picked ? '#fff4b5' : '#fff6da');
  return `<g opacity="${it.dim ? 0.45 : 1}"><path d="${segment(i * step, step - W.gap, W.ring, W.outer)}" fill="${fill}" stroke="${line}" stroke-width="${wide}" stroke-linejoin="round"/><g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k})"><image href="${srcOf(it.icon)}" x="-20" y="-32" width="40" height="40"/>${count}${name}</g></g>`;
}
/** กลางวง : ชื่อของที่ชี้ เหตุที่ยังใช้ไม่ได้ และคีย์ลัดของมัน */
function center(it, title, back) {
  const lines = it ? [[it.text, 17, '#fff6da'], [it.why, 12, '#ffb08f'], [it.key, 13, '#ffe4a0']] : [[title, 16, '#ffe4a0'], [back, 12.5, '#fff6da']];
  const shown = lines.filter(([t]) => t), top = 5 - (shown.length - 1) * 10;
  return `<circle r="${W.inner}" fill="#15130eb8" stroke="#e4cd9255"/>${shown.map(([t, size, fill], i) => text(top + i * 20, t, [...t].length > W.wide ? size * 0.78 : size, fill)).join('')}`;
}

/** items() = ช่องของวงหลัก ณ ตอนกาง : { icon, text, n?, dim?, on?, why?, key?, go() } หรือ { …, list: [ช่องของวงย่อย] }
 *  → { box, veil, press() กด Space ลง, release() ปล่อย, tap() ปุ่มมือถือ, close(), open() } · veil = ผืนรับเมาส์และนิ้วตอนกาง */
export function createWheel(items) {
  const box = svg('p-wheel', '-200 -200 400 400', ''), veil = el('div'); box.toggleAttribute('hidden', true); box.setAttribute('aria-label', T.wheel); veil.id = 'p-veil'; veil.hidden = true;
  const s = { open: false, held: false, touch: false, list: [], title: '', main: null, now: -1, pos: [0, 0], last: null }; let timer = 0;
  function draw() {
    const back = s.touch ? (s.main ? T.tapBack : T.tapShut) : s.main ? T.clickBack : T.letGo, dot = s.touch ? '' : `<circle cx="${s.pos[0].toFixed(1)}" cy="${s.pos[1].toFixed(1)}" r="4" fill="#fff"/>`;
    box.innerHTML = s.list.map((it, i) => tile(i, s.list.length, it, i === s.now)).join('') + center(s.list[s.now], s.title, back) + dot;
  }
  function show(list, title, main) { Object.assign(s, { list, title, main, now: -1, pos: [0, 0] }); draw(); }
  function unfold(touch, from = items, title = T.wheelTitle) {
    Object.assign(s, { open: true, touch, last: null }); show(from(), title, null);
    box.toggleAttribute('hidden', false); veil.hidden = false; document.body.classList.add('p-slow');
  }
  function close() { clearTimeout(timer); s.open = s.held = false; veil.hidden = true; box.toggleAttribute('hidden', true); document.body.classList.remove('p-slow'); }
  const back = () => { if (s.main) show(s.main, T.wheelTitle, null); else close(); };
  function choose() {
    const it = s.list[s.now]; if (!it) return back();
    if (it.list) return show(it.list, it.text, s.list);
    close(); return it.go();
  }
  const scale = () => 400 / box.getBoundingClientRect().width;
  function aim(pos) { const now = pickAt(...pos, s.list.length), moved = !s.touch; s.pos = pos; if (now !== s.now || moved) { s.now = now; draw(); } }
  /** นิ้วแตะตรงไหนของวง */
  const inside = (e) => { const r = box.getBoundingClientRect(), k = scale(); return [(e.clientX - r.left) * k - 200, (e.clientY - r.top) * k - 200]; };
  addEventListener('pointermove', (e) => {
    if (!s.open || e.pointerType !== 'mouse') return;
    const k = scale(), from = s.last ?? [e.clientX, e.clientY]; s.last = [e.clientX, e.clientY];
    if (!s.touch) aim(nudge(s.pos, (e.clientX - from[0]) * k * W.speed, (e.clientY - from[1]) * k * W.speed));
  });
  veil.addEventListener('contextmenu', (e) => e.preventDefault());
  veil.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); s.touch = e.pointerType !== 'mouse';
    if (s.touch) aim(inside(e)); else if (e.button === 0) choose(); else back();
  });
  veil.addEventListener('pointermove', (e) => { if (s.touch && e.buttons) aim(inside(e)); });
  veil.addEventListener('pointerup', (e) => { if (!s.touch || !s.open) return; if (Math.hypot(...inside(e)) > W.outer) close(); else choose(); });
  onLost(close); addEventListener('resize', close);
  return {
    box, veil, close, open: () => s.open,
    press() { if (s.open) { choose(); return; } s.held = true; timer = setTimeout(() => unfold(false), W.hold); },
    /** ปล่อย Space : ชี้ช่องอยู่ = ทำ · เพิ่งเปิดวงย่อย = กางค้างให้เลือกต่อ */
    release() { clearTimeout(timer); if (!s.held) return; s.held = false; if (s.open && (s.now >= 0 || !s.main)) choose(); },
    /** from, title = วงอื่นที่ไม่ใช่วงหลัก (ปุ่มท่า) */
    tap(from = items, title = T.wheelTitle) { if (s.open) close(); else unfold(true, from, title); },
  };
}
