// wheelView.js — วงล้อสองชั้น : กดค้างแล้วกาง ลากเลือกหมวด ลากออกวงนอกเลือกของ ปล่อย = ใช้ · มือถือปล่อยนิ้วแล้ววงล้อค้างให้แตะเลือกได้
import { onLost } from '../inputGuard.js';
import { PLAY_TEXT as T, WHEEL as W } from './configPlay.js';
import { el, srcOf, svg } from './dom.js';
import { itemAngle, pickAt, polar, segment } from './wheelRules.js';

const SMALL = 8;   // ชื่อยาวกว่านี้ใช้ตัวเล็กลง
const text = (y, t, size, fill) => `<text y="${y}" font-size="${size}" fill="${fill}">${t}</text>`;
function tile(deg, w, r, R, mid, { icon, text: name, n, dim, on }, picked) {
  const [x, y] = polar(deg, mid), shape = `<path d="${segment(deg, w, r, R)}" fill="${picked ? '#94602c' : on ? '#36534aed' : '#192b27ed'}" stroke="${picked ? '#ffde82' : '#dec896aa'}" stroke-width="${picked ? 3 : 1}" stroke-linejoin="round"/>`;
  const count = n ? `<text x="15" y="-18" font-size="12" fill="#ffe4a0">${n}</text>` : '';
  return `<g opacity="${dim ? 0.55 : 1}">${shape}<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><image href="${srcOf(icon)}" x="-17" y="-27" width="34" height="34"/>${count}${text(22, name, [...name].length > SMALL ? 11.5 : 14, picked ? '#fff4b5' : '#fff')}</g></g>`;
}
const CENTER = `<circle r="34" fill="#17211f"/>${text(-2, '×', 23, '#ffe4a0')}${text(16, T.cancel, 12, '#ffe4a0')}`;

/** items() = ของทั้งห้าหมวดตอนกาง → { box, veil, begin(x, y, now), move(x, y), end(ok), lift(), open() } · now = กางทันที · lift = ปล่อยนิ้วจากปุ่มวงล้อ : เลือกของแล้ว = ใช้ ยัง = กางค้าง · veil = ผืนรับนิ้วตอนกางค้าง */
export function createWheel(items) {
  const box = svg('p-wheel', '-200 -200 400 400', ''); box.toggleAttribute('hidden', true); box.setAttribute('aria-label', T.wheel);
  const veil = el('div'); veil.id = 'p-veil'; veil.hidden = true;
  let off = false, timer = 0, held = false, open = false, from = null, at = null, list = [], now = { cat: -1, item: -1 };
  function draw() {
    const cats = T.cats.map(([, name, icon], i) => tile(i * W.step, 70, 38, 114, 79, { icon, text: name }, i === now.cat && now.item < 0));
    const more = now.cat < 0 ? [] : list[now.cat].map((it, i, all) => tile(itemAngle(now.cat, i, all.length), 28, 119, 196, 157, it, i === now.item));
    box.innerHTML = cats.join('') + more.join('') + CENTER;
  }
  function unfold() { open = true; list = items(); now = { cat: -1, item: -1 }; draw(); box.toggleAttribute('hidden', false); document.body.classList.add('p-slow'); if (at) move(...at); }
  function fold() { clearTimeout(timer); held = open = false; from = at = null; veil.hidden = true; box.toggleAttribute('hidden', true); document.body.classList.remove('p-slow'); }
  /** จุดบนจอ → พิกัดในวง */
  const inside = (x, y) => { const r = box.getBoundingClientRect(), k = 400 / r.width; return [(x - r.left) * k - 200, (y - r.top) * k - 200]; };
  function move(x, y) {
    at = [x, y];
    if (!open || (from && Math.hypot(x - from[0], y - from[1]) < W.move)) return;
    from = null;
    const p = inside(x, y), next = pickAt(...p, now.cat, (c) => list[c].length); off = Math.hypot(...p) > W.outer;
    if (next.cat !== now.cat || next.item !== now.item) { now = next; draw(); }
  }
  function end(ok) {
    if (!held) return null;
    const was = open, it = ok && open && now.cat >= 0 ? list[now.cat][now.item] : null;
    fold(); it?.go();
    return was ? 'done' : 'tap';
  }
  function lift() { if (now.item >= 0) end(true); else if (held) { from = null; veil.hidden = false; } }
  veil.addEventListener('pointerdown', (e) => { e.preventDefault(); move(e.clientX, e.clientY); });
  veil.addEventListener('pointermove', (e) => { if (e.buttons) move(e.clientX, e.clientY); });
  veil.addEventListener('pointerup', () => { if (now.item >= 0 || now.cat < 0 || off) end(true); });   // แตะนอกวงหรือกลางวง = ปิด
  onLost(() => end(false)); addEventListener('resize', () => end(false));
  return {
    box, veil, move, end, lift, open: () => open, held: () => held,
    begin(x, y, at1 = false) { if (held) return false; held = true; from = [x, y]; at = null; if (at1) unfold(); else timer = setTimeout(unfold, W.hold); return true; },
  };
}
