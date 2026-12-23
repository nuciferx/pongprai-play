// hud.js — หน้าจอ : จอยเดิน ปุ่มทำ เป้าหมาย กระเป๋า ข้อความ ม่านดำ · รู้จักแค่ DOM
import { BAG, ITEM, VITAL } from './config.js';
import { onLost, primary, released } from './inputGuard.js';
const $ = (id) => document.getElementById(id);
const STICK = 46, DEAD = 0.14, SAY_MS = 4200, RECENT = 5;
const el = (tag, cls, ...kids) => { const d = document.createElement(tag); if (cls) d.className = cls; d.append(...kids); return d; };

export function stick(onMove) {
  const pad = $('stick'), knob = $('knob'); let id = null;
  const push = (x, y) => { const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1; knob.style.transform = `translate(${x * k * STICK}px,${y * k * STICK}px)`; onMove(l < DEAD ? 0 : x * k, l < DEAD ? 0 : y * k); };
  const aim = (e) => { const r = pad.getBoundingClientRect(); push((e.clientX - r.left - r.width / 2) / STICK, (e.clientY - r.top - r.height / 2) / STICK); };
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
const img = (id) => { const i = new Image(); i.src = `icons/${id}.png`; i.alt = ''; return i; };

/** บรรทัดรองของแถว : ข้อความ หรือรายการ { text, miss } (miss = ยังขาด ขึ้นสีแดง) */
const lines = (sub) => typeof sub === 'string' ? [sub] : (sub ?? []).map((u) => el('span', u.miss ? 'miss' : 'got', u.text));
/** ช่องของหนึ่งช่อง : รูป จำนวนที่มุม ชื่อใต้รูป · onTap = แตะแล้วทำอะไร (ไม่มี = ดูอย่างเดียว) */
function cell(id, n, onTap) {
  const c = el(onTap ? 'button' : 'div', 'cell', img(id), el('b', '', String(n)), el('small', '', ITEM[id])); c.title = ITEM[id];
  if (onTap) c.addEventListener('click', onTap);
  return c;
}
const grid = (cells, empty) => (cells.length ? el('div', 'grid', ...cells) : el('p', 'none', empty));
/** การ์ดกระเป๋า : ตารางช่องแยกหมวด · บนสุดบอกน้ำหนักกับพิกัด */
function pack(bag, load) {
  $('pick-title').textContent = 'กระเป๋า'; delete $('pick').dataset.kind;
  const groups = BAG.flatMap((g) => { const ids = g.ids.filter((k) => bag[k] > 0); return ids.length ? [el('div', 'group', g.name), grid(ids.map((k) => cell(k, bag[k])))] : []; });
  $('pick-list').replaceChildren(el('p', 'load', load), ...(groups.length ? groups : [el('p', 'none', 'ยังไม่มีอะไรในกระเป๋า')]));
  $('pick').hidden = false;
}
export function runButton() {
  let run = false;   // ปุ่มวิ่งบนจอ (กดสลับ) · คีย์บอร์ดใช้ Shift ค้าง
  $('run').addEventListener('click', () => { run = !run; $('run').classList.toggle('on', run); $('run').setAttribute('aria-pressed', String(run)); });
  return () => run;
}

/** on = { move(x, y), act(), release?(ok), drag?(dx, dy), alt(), sound(), dress(), eat(), reset(), again() } */
export function createHud(on) {
  stick(on.move);
  const held = holdButton($('act'), on.act, on.release, on.drag); holdButton($('alt'), on.alt);
  $('sound').addEventListener('click', on.sound); $('dress').addEventListener('click', on.dress); $('eat').addEventListener('click', on.eat); $('reset').addEventListener('click', () => { $('ask').hidden = false; });
  $('ask-no').addEventListener('click', () => { $('ask').hidden = true; }); $('pick-close').addEventListener('click', () => { $('pick').hidden = true; }); $('ask-yes').addEventListener('click', on.reset); $('stay').addEventListener('click', on.again);
  const running = runButton();
  let timer = 0, bagKey = '', goalKey = '', needKey = '', seen = {}, recent = [], lastBag = {}, load = '';
  $('bag-open').addEventListener('click', () => pack(lastBag, load));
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
    /** แถบล่าง : น้ำในบัว + ของที่เพิ่งเปลี่ยนจำนวน RECENT อย่าง · ของทั้งหมดอยู่ในปุ่มกระเป๋า */
    bag(bag, can) {
      const list = Object.keys(ITEM).filter((k) => bag[k] > 0), key = list.map((k) => k + bag[k]).join() + can;
      if (key === bagKey) return; bagKey = key; lastBag = bag;
      for (const k of Object.keys(ITEM)) { if ((bag[k] ?? 0) !== (seen[k] ?? 0)) recent = [k, ...recent.filter((r) => r !== k)]; seen[k] = bag[k] ?? 0; }
      const chip = (id, n, name) => { const d = el('div', 'chip', img(id), String(n)); d.title = name; return d; };
      const show = recent.filter((k) => bag[k] > 0).slice(0, RECENT);
      $('bag').replaceChildren(...(can === null ? [] : [chip('water', can, 'น้ำในบัว')]), ...show.map((k) => chip(k, bag[k], ITEM[k])));
      text('bag-count', String(list.length));
    },
    goal(q, pct) {
      const key = q ? q.id + q.now : 'end'; $('bar').style.width = pct + '%'; text('pct', `ที่ดินฟื้นแล้ว ${pct}%`);
      if (key === goalKey) return; goalKey = key;
      text('goal', q ? q.text + (q.max > 1 ? `  ${q.now}/${q.max}` : '') : 'ที่ดินพร้อมแล้ว');
      $('goal').classList.remove('pop'); void $('goal').offsetWidth; $('goal').classList.add('pop');
    },
    /** แถบความอิ่มกับแรง · cap = แรงเต็มได้แค่ไหน (หิวแล้วส่วนเกินเป็นลายขีด) · น้ำหนักที่แบก (ซ่อนเมื่อกระเป๋าเบา) */
    vitals(food, energy, cap, kg, carry) {
      const top = Math.max(VITAL.max, cap);   // กินเนื้อย่างแล้วแรงเต็มเกิน 100 : ย่อแถบให้พอดี
      $('food').style.width = food + '%'; $('energy').style.width = energy / top * 100 + '%'; $('cap').style.width = (top - cap) / top * 100 + '%';
      $('food').classList.toggle('low', food < VITAL.hungry); $('energy').classList.toggle('low', energy < VITAL.tired);
      load = `แบกอยู่ ${Math.round(kg)}/${carry} กก.${kg > carry ? ' · หนักเกิน เดินช้าลง' : ''}`;
      $('kg').hidden = kg < carry * 0.3; text('kg', load); $('kg').classList.toggle('heavy', kg > carry * 0.5);
    },
    clock(day, min) { text('clock', `วันที่ ${day} · ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60 / 10) * 10).padStart(2, '0')}`); },
    say(t) { text('say', t); $('say').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('say').hidden = true; }, SAY_MS); },
    /** ตัวเลขลอยขึ้นจากจุดบนจอ */
    float(id, n, x, y) { const d = document.createElement('div'); d.className = 'float'; d.append(img(id), (n > 0 ? '+' : '') + n); d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.append(d); d.addEventListener('animationend', () => d.remove()); },
    async curtain(mid, caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(750); mid(); await wait(650); $('fade').classList.remove('on'); },
    /** ม่านปิดค้างก่อนเปลี่ยนแผนที่ */
    async leave(caption) { $('fade-text').textContent = caption; $('fade').classList.add('on'); await wait(800); },
    end(show, stats = '') { $('end').hidden = !show; text('end-stats', stats); },
    /** การ์ดเลือก : rows = [{ icon, label, sub (ข้อความ หรือ [{ text, miss }]), ok }] · pick(i) เมื่อกดแถวที่ทำได้ · กดแล้วปิดการ์ด */
    choose(title, rows, pick, kind) {
      text('pick-title', title); if (kind) $('pick').dataset.kind = kind; else delete $('pick').dataset.kind;
      $('pick-list').replaceChildren(...rows.map((r, i) => {
        const b = document.createElement('button'), t = document.createElement('span'), name = document.createElement('b'), sub = document.createElement('small');
        b.className = 'row'; b.disabled = !r.ok; name.textContent = r.label; sub.append(...lines(r.sub)); t.append(name, sub);
        if (r.icon) b.append(img(r.icon)); b.append(t);
        b.addEventListener('click', () => { $('pick').hidden = true; pick(i); });
        return b;
      }));
      $('pick').hidden = false;
    },
    /** การ์ดสองฝั่ง : ซ้าย = กระเป๋า · ขวา = ที่ฝาก · แตะช่องแล้วย้ายทั้งกองไปอีกฝั่ง · การ์ดค้างไว้จนกดปิด
     *  read() → { bag:[{id,n}], kept:[{id,n}], load } · move(side, id) side = 'in' | 'out' · all() = เก็บทั้งหมด */
    trade(title, read, move, all) {
      text('pick-title', title); delete $('pick').dataset.kind;
      const draw = () => {
        const s = read(), side = (name, list, dir, empty) => el('div', 'side', el('div', 'group', name), grid(list.map((x) => cell(x.id, x.n, () => { move(dir, x.id); draw(); })), empty));
        const putAll = el('button', 'soft all', 'เก็บทั้งหมด'); putAll.addEventListener('click', () => { all(); draw(); });
        $('pick-list').replaceChildren(el('p', 'load', s.load), el('div', 'trade', side('กระเป๋า · แตะเพื่อเก็บ', s.bag, 'in', 'กระเป๋าว่าง'), side(`${title} · แตะเพื่อหยิบ`, s.kept, 'out', 'ยังไม่มีของ')), putAll);
      };
      draw(); $('pick').hidden = false;
    },
    picking: () => !$('pick').hidden,
    running,
    muted(m) { text('sound', m ? 'เปิดเสียง' : 'ปิดเสียง'); $('sound').dataset.muted = String(m); },
    ready() { $('load').remove(); },
  };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
