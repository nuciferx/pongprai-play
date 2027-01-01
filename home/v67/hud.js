// hud.js — หน้าจอ : จอยเดิน ปุ่มทำ เป้าหมาย กระเป๋า ข้อความ ม่านดำ · รู้จักแค่ DOM
import { BAG, ITEM, VITAL } from './config.js';
import { createStatus, moreMenu } from './hudStatus.js';
import { itemArt } from './itemArt.js';
import { loader } from './loadScreen.js';
import { onLost, primary, released } from './inputGuard.js';
const $ = (id) => document.getElementById(id);
const TRAVEL = 0.365, DEAD = 0.14, SAY_MS = 4200, BODY_BARS = Object.freeze(['warm', 'wake']);
/** การ์ดที่เปิดอยู่บนสุด (ตัวหลังในหน้าอยู่บน) */
const topCard = () => [...document.querySelectorAll('.card:not([hidden])')].at(-1) ?? null;
const el = (tag, cls, ...kids) => { const d = document.createElement(tag); if (cls) d.className = cls; d.append(...kids); return d; };

export function stick(onMove) {
  const pad = $('stick'), knob = $('knob'); let id = null, STICK = 46;   // STICK = ลากได้ไกลเท่านี้ (พิกเซล) ตามขนาดจอยจริง
  const push = (x, y) => { const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1; knob.style.transform = `translate(${x * k * STICK}px,${y * k * STICK}px)`; onMove(l < DEAD ? 0 : x * k, l < DEAD ? 0 : y * k); };
  const aim = (e) => { const r = pad.getBoundingClientRect(); STICK = r.width * TRAVEL; push((e.clientX - r.left - r.width / 2) / STICK, (e.clientY - r.top - r.height / 2) / STICK); };
  const drop = (e) => { if (e && e.pointerId !== id) return; id = null; push(0, 0); };
  pad.addEventListener('pointerdown', (e) => { if (id !== null || !primary(e)) return; e.preventDefault(); id = e.pointerId; pad.setPointerCapture(id); aim(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) { if (released(e)) drop(e); else aim(e); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, drop);
  onLost(() => drop());
}
/** ปุ่มกดค้างได้ : held() บอกว่ายังกดอยู่ · onRelease(ok) ครั้งเดียวต่อการกด : ok = false เมื่อหลุดมือ (นิ้วถูกตัด สลับหน้าต่าง) · onDrag(dx, dy) ระหว่างกดค้างทุกครั้งที่นิ้วขยับ (พิกเซลจากจุดที่กด) · ฟังที่ window เพราะปุ่มอาจซ่อนไประหว่างกด */
export function holdButton(el, onPress, onRelease, onDrag) {
  let down = false, id = null, x0 = 0, y0 = 0;
  const off = (ok) => { if (!down) return; down = false; id = null; el.classList.remove('down'); onRelease?.(ok); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (down || !primary(e)) return; down = true; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; el.classList.add('down'); onPress(); });
  addEventListener('pointerup', (e) => { if (e.pointerId === id) off(true); }); addEventListener('pointercancel', (e) => { if (e.pointerId === id) off(false); });
  if (!onRelease) el.addEventListener('pointerleave', () => off(false));
  addEventListener('pointermove', (e) => { if (!down || e.pointerId !== id) return; if (released(e)) off(false); else onDrag?.(e.clientX - x0, e.clientY - y0); }); onLost(() => off(false));
  return () => down;
}
/** น้ำในบัวเป็นของเกมฟาร์มเดิม ยังใช้รูปเก่า */
const OLD_ART = Object.freeze({ water: 'icons/water.png' });
const img = (id) => { const i = new Image(); i.src = OLD_ART[id] ?? itemArt(id); i.alt = ''; return i; };

/** บรรทัดรองของแถว : ข้อความ หรือรายการ { text, miss } (miss = ยังขาด ขึ้นสีแดง · note = บอกเฉย ๆ) */
const lines = (sub) => typeof sub === 'string' ? [sub] : (sub ?? []).map((u) => el('span', u.miss ? 'miss' : u.note ? 'note' : 'got', u.text));
/** ช่องของหนึ่งช่อง : รูป จำนวนที่มุม ชื่อใต้รูป · onTap = แตะแล้วทำอะไร (ไม่มี = ดูอย่างเดียว) */
function cell(id, n, onTap) {
  const c = el(onTap ? 'button' : 'div', 'cell', img(id), el('b', '', String(n)), el('small', '', ITEM[id])); c.title = ITEM[id];
  if (onTap) c.addEventListener('click', onTap);
  return c;
}
const grid = (cells, empty) => (cells.length ? el('div', 'grid', ...cells) : el('p', 'none', empty));
/** การ์ดที่เปิดตอนนิ้วยังแตะปุ่มอยู่ : คลิกที่ตามมาจากการแตะเดิมตกลงบนแถวใต้นิ้ว ต้องไม่นับ → เริ่มนับเมื่อแตะลงบนการ์ดเอง (คีย์บอร์ด detail = 0 นับเสมอ) */
let touched = false;
function guardCard() {
  $('pick').addEventListener('pointerdown', () => { touched = true; }, true);
  $('pick').addEventListener('click', (e) => { if (!touched && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);
}
function showCard() { if ($('pick').hidden) touched = false; $('pick').hidden = false; }
/** ของในการ์ดกระเป๋า : ตารางช่องแยกหมวด · บนสุดบอกน้ำหนักกับพิกัด */
function stuff(bag, load) {
  const groups = BAG.flatMap((g) => { const ids = g.ids.filter((k) => bag[k] > 0); return ids.length ? [el('div', 'group', g.name), grid(ids.map((k) => cell(k, bag[k])))] : []; });
  return [el('p', 'load', load), ...(groups.length ? groups : [el('p', 'none', 'ยังไม่มีอะไรในกระเป๋า')])];
}
export function runButton() {
  let run = false;   // ปุ่มวิ่งบนจอ (กดสลับ) · คีย์บอร์ดใช้ Shift ค้าง
  $('run').addEventListener('click', () => { run = !run; $('run').classList.toggle('on', run); $('run').setAttribute('aria-pressed', String(run)); });
  return () => run;
}

/** on = { move(x, y), act(), release?(ok), drag?(dx, dy), alt(), sound(), dress(), eat(), craft?(), turn?() หมุนของที่กำลังวาง, unplace?() เลิกวาง, reset(), again() } */
export function createHud(on) {
  stick(on.move); guardCard();
  const held = holdButton($('act'), on.act, on.release, on.drag); holdButton($('alt'), on.alt);
  $('sound').addEventListener('click', on.sound); $('dress').addEventListener('click', on.dress); $('eat').addEventListener('click', on.eat); $('craft')?.addEventListener('click', () => on.craft?.()); $('reset').addEventListener('click', () => { $('ask').hidden = false; });
  $('place-turn')?.addEventListener('click', () => on.turn?.()); $('place-cancel')?.addEventListener('click', () => on.unplace?.());
  $('ask-no').addEventListener('click', () => { $('ask').hidden = true; }); $('pick-close').addEventListener('click', () => { $('pick').hidden = true; }); $('ask-yes').addEventListener('click', on.reset); $('stay').addEventListener('click', on.again);
  const running = runButton(), status = createStatus(); moreMenu();
  const painters = {};   // ชนิดการ์ด → ตัววาดแทนรายการแถวแบบเดิม
  let timer = 0, bagKey = '', goalKey = '', needKey = '', lastBag = {}, load = '';
  function openBag() {
    const own = painters.bag, fill = () => stuff(lastBag, load);
    text('pick-title', own?.title ?? 'กระเป๋า'); $('pick').dataset.kind = 'bag'; showCard();
    if (own) own.draw({ box: $('pick-list'), stuff: fill }); else $('pick-list').replaceChildren(...fill());
  }
  $('bag-open').addEventListener('click', openBag);
  const hideRevive = (all) => { $('bar').parentElement.hidden = $('pct').hidden = true; $('goal').hidden = all; };
  const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  return {
    held,
    offer(o) {
      $('act').hidden = !o; $('alt').hidden = !o?.alt; if (!o) return;
      text('act-label', o.label); $('act').classList.toggle('stop', !!o.stop || o.ok === false); if (o.alt) text('alt-label', o.alt.label);
    },
    /** เหนือปุ่ม : ช่องอะไหล่ของเครื่องตรงหน้า (ใส่แล้ว มีในกระเป๋า ยังขาด) เหตุที่ยังทำไม่ได้ หรือคำบอก (offer.hint · note ของแผนที่) */
    hint(o, note) {
      const parts = o?.parts, key = parts ? o.title + parts.map((p) => p.id + p.state).join() : '';
      const why = o?.stop || o?.hint || note; $('why').hidden = !why; $('why').classList.toggle('tip', !o?.stop); if (why) text('why', why);
      $('need').hidden = !parts; if (key === needKey) return; needKey = key; if (!parts) return;
      text('need-title', `${o.title} · ใส่แล้ว ${parts.filter((p) => p.state === 'fit').length}/${parts.length}`);
      $('need-list').replaceChildren(...parts.map((p) => { return el('div', 'slot ' + p.state, img(p.id), el('small', '', ITEM[p.id])); }));
    },
    /** ของทั้งหมดอยู่ในปุ่มกระเป๋า (ป้ายบอกจำนวนชนิด) · แถบล่างเหลือแค่น้ำในบัวของเกมเดิม (can = null ไม่มีบัว) */
    bag(bag, can) {
      const list = Object.keys(ITEM).filter((k) => bag[k] > 0), key = list.map((k) => k + bag[k]).join() + can;
      if (key === bagKey) return; bagKey = key; lastBag = bag;
      const water = el('div', 'chip', img('water'), String(can)); water.title = 'น้ำในบัว';
      $('bag').replaceChildren(...(can === null ? [] : [water]));
      text('bag-count', String(list.length));
    },
    /** pct = null : ไม่มีแถบที่ดินฟื้น (บทที่ 1) · ไม่มีเป้าหมายด้วย = ซ่อนทั้งก้อน */
    goal(q, pct) {
      const key = q ? q.id + q.now : 'end', bare = pct == null;
      if (bare) hideRevive(!q); else { $('bar').style.width = pct + '%'; text('pct', `ที่ดินฟื้นแล้ว ${pct}%`); }
      if (key === goalKey) return; goalKey = key;
      text('goal', q ? q.text + (q.max > 1 ? `  ${q.now}/${q.max}` : '') : bare ? '' : 'ที่ดินพร้อมแล้ว');
      $('goal').classList.remove('pop'); void $('goal').offsetWidth; $('goal').classList.add('pop');
    },
    /** body = { warm, wake } อุ่นกับความตื่นของบทที่ 1 (null = เกมเดิม สองแถบ) · แถบความอิ่มกับแรง · cap = แรงเต็มได้แค่ไหน (หิวแล้วส่วนเกินเป็นลายขีด) · น้ำหนักที่แบก (ซ่อนเมื่อกระเป๋าเบา) */
    vitals(food, energy, cap, kg, carry, body = null) {
      const top = Math.max(VITAL.max, cap);   // กินเนื้อย่างแล้วแรงเต็มเกิน 100 : ย่อแถบให้พอดี
      $('food').style.width = food + '%'; $('energy').style.width = energy / top * 100 + '%'; $('cap').style.width = (top - cap) / top * 100 + '%';
      $('food').classList.toggle('low', food < VITAL.hungry); $('energy').classList.toggle('low', energy < VITAL.tired);
      for (const id of BODY_BARS) {
        $(id).parentElement.hidden = $(id + '-name').hidden = !body; if (!body) continue;
        $(id).style.width = body[id] + '%'; $(id).classList.toggle('low', body[id] < VITAL.hungry);
      }
      load = `แบกอยู่ ${Math.round(kg)}/${carry} กก.${kg > carry ? ' · หนักเกิน เดินช้าลง' : ''}`;
      $('kg').hidden = kg < carry * 0.3; text('kg', load); $('kg').classList.toggle('heavy', kg > carry * 0.5);
      status.draw({ food, energy, cap, kg, carry, body });
    },
    clock(day, min) { text('clock', `วันที่ ${day} · ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60 / 10) * 10).padStart(2, '0')}`); },
    /** --under = ใต้กล่องเป้าหมาย (สูงไม่เท่ากันทุกขั้น) ให้หน้าจอตั้งวางข้อความไม่ทับ */
    say(t) { text('say', t); $('say').style.setProperty('--under', `${Math.ceil($('quest').getBoundingClientRect().bottom) + 12}px`); $('say').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('say').hidden = true; }, SAY_MS); },
    /** ตัวเลขลอยขึ้นจากจุดบนจอ */
    float(id, n, x, y) { const d = document.createElement('div'); d.className = 'float'; d.append(img(id), (n > 0 ? '+' : '') + n); d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); d.addEventListener('animationend', () => d.remove()); },
    async curtain(mid, caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(750); mid(); await wait(650); $('fade').classList.remove('on'); },
    /** ม่านปิดค้างก่อนเปลี่ยนแผนที่ */
    async leave(caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(800); },
    end(show, stats = '') { $('end').hidden = !show; text('end-stats', stats); },
    /** การ์ดเลือก : rows = [{ icon, label, sub (ข้อความ หรือ [{ text, miss }]), ok }] · pick(i) เมื่อกดแถวที่ทำได้ · กดแล้วปิดการ์ด */
    choose(title, rows, pick, kind) {
      text('pick-title', title); if (kind) $('pick').dataset.kind = kind; else delete $('pick').dataset.kind;
      if (painters[kind]) { showCard(); painters[kind].draw({ box: $('pick-list'), rows, pick, close: () => { $('pick').hidden = true; } }); return; }
      $('pick-list').replaceChildren(...rows.map((r, i) => {
        const b = document.createElement('button'), t = document.createElement('span'), name = document.createElement('b'), sub = document.createElement('small');
        b.className = 'row'; b.disabled = !r.ok; name.textContent = r.label; sub.append(...lines(r.sub)); t.append(name, sub);
        if (r.icon) b.append(img(r.icon)); b.append(t);
        b.addEventListener('click', () => { $('pick').hidden = true; pick(i); });
        return b;
      }));
      showCard();
    },
    /** วาดการ์ดชนิด kind เอง : draw({ box, rows, pick, close }) หลังการ์ดเปิด · pick ไม่ปิดการ์ดให้ · การ์ดกระเป๋า ('bag') ได้ { box, stuff() } และใช้ title เป็นหัวการ์ด */
    paint(kind, draw, title) { painters[kind] = { draw, title }; },
    /** การ์ดสองฝั่ง : ซ้าย = กระเป๋า · ขวา = ที่ฝาก · แตะช่องแล้วย้ายทั้งกองไปอีกฝั่ง · การ์ดค้างไว้จนกดปิด
     *  read() → { bag:[{id,n}], kept:[{id,n}], load } · move(side, id) side = 'in' | 'out' · all() = เก็บทั้งหมด */
    trade(title, read, move, all) {
      text('pick-title', title); delete $('pick').dataset.kind;
      const draw = () => {
        const s = read(), side = (name, list, dir, empty) => el('div', 'side', el('div', 'group', name), grid(list.map((x) => cell(x.id, x.n, () => { move(dir, x.id); draw(); })), empty));
        const putAll = el('button', 'soft all', 'เก็บทั้งหมด'); putAll.addEventListener('click', () => { all(); draw(); });
        $('pick-list').replaceChildren(el('p', 'load', s.load), el('div', 'trade', side('กระเป๋า · แตะเพื่อเก็บ', s.bag, 'in', 'กระเป๋าว่าง'), side(`${title} · แตะเพื่อหยิบ`, s.kept, 'out', 'ยังไม่มีของ')), putAll);
      };
      draw(); showCard();
    },
    /** มีการ์ดเปิดอยู่ไหม · kind = เฉพาะการ์ดชนิดนั้น */
    picking: (kind) => !$('pick').hidden && (!kind || $('pick').dataset.kind === kind),
    /** กล่องถามเริ่มใหม่เปิดอยู่ */
    asking: () => !$('ask').hidden,
    closePick() { $('pick').hidden = true; },
    openBag,
    /** ชนิดของการ์ดบนสุด (รวมการ์ดที่ไม่ใช่ #pick) | null · closeCard = กดปุ่ม data-close ของการ์ดนั้น · covered = มีการ์ดหรือม่านดำบังจอ */
    card: () => { const c = topCard(); return c && (c.dataset.kind || c.id || c.className); },
    closeCard() { topCard()?.querySelector('[data-close]')?.click(); },
    covered: () => !!topCard() || $('fade').classList.contains('on'),
    /** ปุ่มทำของ (ซ่อนไว้จนกว่าจะเรียก) · fresh = จุดเตือนว่ามีของที่ทำได้แล้ว */
    craft(fresh) { $('craft').hidden = false; $('craft').classList.toggle('fresh', fresh); },
    /** ปุ่มหมุน/ยกเลิก ระหว่างเลือกจุดวางของ */
    placing(on) { $('placing').hidden = !on; },
    running,
    muted(m) { text('sound', m ? 'เปิดเสียง' : 'ปิดเสียง'); $('sound').dataset.muted = String(m); },
    /** ฉากพร้อมแล้ว → ม่านโหลดเปิดหลังวาดเฟรมแรก · wake = เรียกในจังหวะกดปุ่มเริ่ม · คืน promise เมื่อม่านเปิด */
    ready(wake) { return loader.reveal(wake); },
  };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
