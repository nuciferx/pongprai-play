// hud.js — หน้าจอที่ 1 : เป้าหมาย น้ำหนักที่แบก ปุ่มทำ/วางของ ข้อความ ขอบจอมืด ม่าน การ์ดจบ · รู้จักแค่ DOM
import { holdButton, stick } from '../home-plot/hud.js';
import { ITEM, LIMIT } from './config.js';

const $ = (id) => document.getElementById(id);
const SAY_MS = 5200;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };

/** on = { move(x,y), act(), alt(), sound(), look(), reset() } */
export function createHud(on) {
  stick(on.move);
  const held = holdButton($('act'), on.act); holdButton($('alt'), on.alt);
  $('sound').addEventListener('click', on.sound); $('look').addEventListener('click', on.look);
  $('reset').addEventListener('click', () => { $('ask').hidden = false; });
  $('ask-no').addEventListener('click', () => { $('ask').hidden = true; }); $('ask-yes').addEventListener('click', on.reset);
  $('again').addEventListener('click', on.reset);
  let timer = 0, bagKey = '', goalKey = '';
  return {
    held,
    offer(o) { $('act').hidden = !o; if (!o) return; text('act-label', o.label); $('act').classList.toggle('stop', !!o.stop); },
    /** ปุ่มวางของ : name = ของชิ้นที่จะวาง หรือ null */
    drop(name) { $('alt').hidden = !name; if (name) text('alt', `วาง${name}`); },
    bag(bag, kg) {
      const key = bag.join() + kg; if (key === bagKey) return; bagKey = key;
      const chip = (t, cls = '') => { const d = document.createElement('div'); d.className = 'chip ' + cls; d.textContent = t; return d; };
      const counts = bag.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map());
      $('bag').replaceChildren(chip(`แบก ${kg}/${LIMIT} กก.`, kg > LIMIT - 2 ? 'full' : 'kg'), ...[...counts].map(([id, n]) => chip(ITEM[id].name + (n > 1 ? ` ×${n}` : ''))));
    },
    goal(t) {
      if (t === goalKey) return; goalKey = t; text('goal', t);
      $('goal').classList.remove('pop'); void $('goal').offsetWidth; $('goal').classList.add('pop');
    },
    clock(min) { text('clock', `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor((min % 60) / 10) * 10).padStart(2, '0')}`); },
    say(t) { text('say', t); $('say').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('say').hidden = true; }, SAY_MS); },
    /** ขอบจอมืดเมื่อน้ำลึก 0–1 · สั่นจอเป็นงานของกล้อง */
    dim(k) { $('dim').style.opacity = k.toFixed(2); },
    async curtain(mid, caption) { text('fade-text', caption); $('fade').classList.add('on'); await wait(900); mid(); await wait(700); $('fade').classList.remove('on'); },
    /** การ์ดจบที่ 1 พร้อมรายการของที่แบกออกมา */
    end(bag) { $('end-bag').textContent = bag.map((id) => ITEM[id].name).join(' · '); $('end').hidden = false; },
    /** ปุ่มสลับกล้อง : บอกมุมที่จะสลับไป */
    look(pov) { text('look', pov ? 'มุมสูง' : 'มุมสายตา'); },
    muted(m) { text('sound', m ? 'เปิดเสียง' : 'ปิดเสียง'); },
    playing(on) { $('play').hidden = !on; },
    ready() { $('load').remove(); },
  };
}
