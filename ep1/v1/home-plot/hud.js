// hud.js — หน้าจอ : จอยเดิน ปุ่มทำ เป้าหมาย กระเป๋า ข้อความ ม่านดำ · รู้จักแค่ DOM
import { ITEM } from './config.js';
const $ = (id) => document.getElementById(id);
const STICK = 46, DEAD = 0.14, SAY_MS = 4200;

export function stick(onMove) {
  const pad = $('stick'), knob = $('knob'); let id = null;
  const push = (x, y) => { const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1; knob.style.transform = `translate(${x * k * STICK}px,${y * k * STICK}px)`; onMove(l < DEAD ? 0 : x * k, l < DEAD ? 0 : y * k); };
  const aim = (e) => { const r = pad.getBoundingClientRect(); push((e.clientX - r.left - r.width / 2) / STICK, (e.clientY - r.top - r.height / 2) / STICK); };
  const drop = (e) => { if (e && e.pointerId !== id) return; id = null; push(0, 0); };
  pad.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; pad.setPointerCapture(id); aim(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) aim(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, drop);
  addEventListener('blur', () => drop());
}
/** ปุ่มกดค้างได้ : held() บอกว่ายังกดอยู่ */
export function holdButton(el, onPress) {
  let down = false;
  const off = () => { down = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; el.classList.add('down'); onPress(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, off);
  el.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', off);
  return () => down;
}
const img = (id) => { const i = new Image(); i.src = `icons/${id}.png`; i.alt = ''; return i; };

/** on = { move(x, y), act(), alt(), sound(), reset(), again() } */
export function createHud(on) {
  stick(on.move);
  const held = holdButton($('act'), on.act); holdButton($('alt'), on.alt);
  $('sound').addEventListener('click', on.sound); $('reset').addEventListener('click', () => { $('ask').hidden = false; });
  $('ask-no').addEventListener('click', () => { $('ask').hidden = true; }); $('ask-yes').addEventListener('click', on.reset); $('stay').addEventListener('click', on.again);
  let timer = 0, bagKey = '', goalKey = '';
  const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  return {
    held,
    offer(o) {
      $('act').hidden = !o; $('alt').hidden = !o?.alt; if (!o) return;
      text('act-label', o.label); $('act').classList.toggle('stop', !!o.stop); if (o.alt) text('alt', o.alt.label);
    },
    bag(bag, can) {
      const list = Object.keys(ITEM).filter((k) => bag[k] > 0), key = list.map((k) => k + bag[k]).join() + can;
      if (key === bagKey) return; bagKey = key;
      const chip = (id, n, name) => { const d = document.createElement('div'); d.className = 'chip'; d.title = name; d.append(img(id), String(n)); return d; };
      $('bag').replaceChildren(...(can === null ? [] : [chip('water', can, 'น้ำในบัว')]), ...list.map((k) => chip(k, bag[k], ITEM[k])));
    },
    goal(q, pct) {
      const key = q ? q.id + q.now : 'end'; $('bar').style.width = pct + '%'; text('pct', `ที่ดินฟื้นแล้ว ${pct}%`);
      if (key === goalKey) return; goalKey = key;
      text('goal', q ? q.text + (q.max > 1 ? `  ${q.now}/${q.max}` : '') : 'ที่ดินพร้อมแล้ว');
      $('goal').classList.remove('pop'); void $('goal').offsetWidth; $('goal').classList.add('pop');
    },
    clock(day, min) { text('clock', `วันที่ ${day} · ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60 / 10) * 10).padStart(2, '0')}`); },
    say(t) { text('say', t); $('say').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('say').hidden = true; }, SAY_MS); },
    /** ตัวเลขลอยขึ้นจากจุดบนจอ */
    float(id, n, x, y) { const d = document.createElement('div'); d.className = 'float'; d.append(img(id), '+' + n); d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); d.addEventListener('animationend', () => d.remove()); },
    async curtain(mid, caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(750); mid(); await wait(650); $('fade').classList.remove('on'); },
    /** ม่านปิดค้างก่อนเปลี่ยนแผนที่ */
    async leave(caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(800); },
    end(show, stats = '') { $('end').hidden = !show; text('end-stats', stats); },
    muted(m) { text('sound', m ? 'เปิดเสียง' : 'ปิดเสียง'); },
    ready() { $('load').remove(); },
  };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
