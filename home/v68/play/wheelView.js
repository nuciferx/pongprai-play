// wheelView.js — วงเลือกกลางจอ : กด Space ค้าง (มือถือกดปุ่มค้าง) ขยับเมาส์หรือรูดนิ้วไปทางช่องที่ต้องการ ปล่อย = ทำ แล้ววงหาย · ช่องที่มีหลายอย่าง ค้างไว้ครู่หนึ่งเปิดเป็นวงใหม่แทนที่
// ระยะนับจากจุดที่เริ่มกด ไม่ต้องลากมากลางจอก่อน · เมาส์คลิกซ้ายเลือกได้ คลิกขวาปิด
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
 *  คอม press() กด Space ลง · release() ปล่อย | มือถือ hold(items?, title?) นิ้วแตะปุ่ม · slide(dx, dy) รูด · lift(ok) ยกนิ้ว → true = แตะเฉย ๆ ไม่ได้รูด
 *  → { box, veil, …, close(), open() } · ปล่อยแล้ววงหายเสมอ · veil = ผืนรับคลิกของเมาส์ตอนกาง */
export function createWheel(items) {
  const box = svg('p-wheel', '-200 -200 400 400', ''), veil = el('div'); box.toggleAttribute('hidden', true); box.setAttribute('aria-label', T.wheel); veil.id = 'p-veil'; veil.hidden = true;
  const s = { open: false, held: false, touch: false, list: [], title: '', now: -1, pos: [0, 0], last: null, at: 0, moved: false }; let timer = 0, dwell = 0;
  function draw() {
    const it = s.list[s.now], mid = it?.list ? { ...it, why: T.stay, key: '' } : s.touch && it ? { ...it, key: '' } : it;
    box.innerHTML = s.list.map((x, i) => tile(i, s.list.length, x, i === s.now)).join('') + center(mid, s.title, T.letGo) + (s.touch && Math.hypot(...s.pos) < 40 ? '' : `<circle cx="${s.pos[0].toFixed(1)}" cy="${s.pos[1].toFixed(1)}" r="${s.touch ? 8 : 4}" fill="#fff" opacity=".9"/>`);
  }
  function show(list, title) { clearTimeout(dwell); Object.assign(s, { list, title, now: -1, pos: [0, 0] }); draw(); }
  function unfold(touch, from = items, title = T.wheelTitle) {
    Object.assign(s, { open: true, touch, last: null, at: performance.now(), moved: false }); show(from(), title);
    box.toggleAttribute('hidden', false); veil.hidden = false; document.body.classList.add('p-slow');
  }
  function close() { clearTimeout(timer); clearTimeout(dwell); s.open = s.held = false; veil.hidden = true; box.toggleAttribute('hidden', true); document.body.classList.remove('p-slow'); }
  const inner = () => { const it = s.list[s.now]; if (s.open && it?.list) show(it.list, it.text); };
  function choose() { const it = s.list[s.now]; close(); it?.go?.(); }
  /** ชี้ช่องที่มีหลายอย่างค้างไว้ครู่หนึ่ง = เปิดวงย่อยแทนที่ แล้วรูดต่อได้เลย */
  function aim(pos) {
    const now = pickAt(...pos, s.list.length); s.pos = pos;
    if (now !== s.now) { s.now = now; s.moved ||= now >= 0; clearTimeout(dwell); if (s.list[now]?.list) dwell = setTimeout(inner, W.dwell); }
    draw();
  }
  const push = (dx, dy, speed) => { const k = 400 / box.getBoundingClientRect().width * speed; aim(nudge(s.pos, dx * k, dy * k)); };
  addEventListener('pointermove', (e) => {
    if (!s.open || s.touch || e.pointerType !== 'mouse') return;
    const from = s.last ?? [e.clientX, e.clientY]; s.last = [e.clientX, e.clientY]; push(e.clientX - from[0], e.clientY - from[1], W.speed);
  });
  veil.addEventListener('contextmenu', (e) => e.preventDefault());
  veil.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (s.touch) return; if (e.button !== 0) close(); else if (s.list[s.now]?.list) inner(); else if (s.now >= 0) choose(); });
  onLost(close); addEventListener('resize', close);
  return {
    box, veil, close, open: () => s.open,
    press() { if (s.held) return; s.held = true; timer = setTimeout(() => unfold(false), W.hold); },
    release() { if (s.held && s.open) choose(); else close(); },
    hold(from, title) { s.held = true; unfold(true, from, title); },
    slide(dx, dy) { if (s.open && s.touch) push(dx, dy, W.swipe); },
    lift(ok) { if (!s.open) return false; const idle = ok && !s.moved && performance.now() - s.at < W.tap; if (ok) choose(); else close(); return idle; },
  };
}
