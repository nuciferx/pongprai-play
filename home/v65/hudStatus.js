// hudStatus.js — สถานะแบบย่อ (ไอคอนเดียว ระดับขึ้นลง ตัวเลขข้าง ๆ) ตัวเลขท้ายหลอด และเมนูย่อย · รู้จักแค่ DOM · ใช้โดย hud.js
import { VITAL } from './config.js';
import { STAT } from './configHud.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls) => { const d = document.createElement(tag); if (cls) d.className = cls; return d; };
/** ปิดเมื่อแตะนอกกล่อง */
const outside = (box, close) => addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) close(); }, true);

function chip(id) {
  const b = el('button', 'stat'), level = el('i', 'lv'), n = el('b');
  b.type = 'button'; b.dataset.k = id; b.title = `${STAT.name[id]} · ${STAT.title}`; b.setAttribute('aria-label', STAT.name[id]);
  level.append(el('i')); b.append(level, n);
  return { box: b, level, n };
}
/** ค่าที่จะแสดงของแต่ละช่อง : { text, pct ระดับ 0–100, low ใกล้อันตราย } | null = ไม่มีช่องนี้ */
function read({ food, energy, cap, kg, carry, body }) {
  const top = Math.max(VITAL.max, cap), whole = (v) => String(Math.round(v));
  const bodyOf = (id) => (body ? { text: whole(body[id]), pct: body[id], low: body[id] < VITAL.hungry } : null);
  return {
    food: { text: whole(food), pct: food, low: food < VITAL.hungry },
    energy: { text: cap < VITAL.max ? `${whole(energy)}/${whole(cap)}` : whole(energy), pct: energy / top * 100, low: energy < VITAL.tired },
    warm: bodyOf('warm'), wake: bodyOf('wake'),
    kg: { text: `${whole(kg)}/${carry}${kg > carry ? STAT.over : ''}`, pct: Math.min(100, kg / carry * 100), low: kg > carry },
  };
}

/** คืน { draw(v) } · v = { food, energy, cap, kg, carry, body } ชุดเดียวกับ hud.vitals */
export function createStatus() {
  const quest = $('quest'), box = $('chips'), chips = Object.fromEntries(STAT.ids.map((id) => [id, chip(id)]));
  let shown = '';
  box.append(...STAT.ids.map((id) => chips[id].box));
  box.addEventListener('click', () => quest.classList.toggle(STAT.open));
  outside(quest, () => quest.classList.remove(STAT.open));
  function draw(v) {
    const now = read(v), key = JSON.stringify(now);
    if (key === shown) return;
    shown = key;
    for (const id of STAT.ids) {
      const c = chips[id], s = now[id], num = $(`${id}-n`);
      c.box.hidden = !s; if (num) num.hidden = !s;
      if (!s) continue;
      c.n.textContent = s.text; c.level.style.setProperty('--p', `${Math.max(0, Math.min(100, s.pct))}%`); c.box.classList.toggle('low', s.low);
      if (num) num.textContent = s.text;
    }
    const why = STAT.body.concat('food', 'energy').filter((id) => now[id]?.low).map((id) => STAT.low[id]);
    $('why-low').hidden = !why.length; $('why-low').textContent = why.join(' · ');
  }
  return { draw };
}

/** ปุ่มเมนู : เปิดปิดรายการปุ่มที่ใช้ไม่บ่อย (ชุด เสียง เริ่มใหม่ ตั้งค่า) */
export function moreMenu() {
  const more = $('more'), list = $('more-list');
  const set = (open) => { list.hidden = !open; more.setAttribute('aria-expanded', String(open)); };
  more.addEventListener('click', () => set(list.hidden));
  list.addEventListener('click', () => set(false));
  outside($('menu'), () => set(false));
}
