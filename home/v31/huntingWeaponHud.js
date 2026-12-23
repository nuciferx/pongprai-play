// huntingWeaponHud.js — ปุ่มเลือกอาวุธ 3 ช่อง (หอก ขวาน เคียว) ต่อท้ายกล่องปุ่มทำงานมุมขวาล่าง · คีย์ลัด 1 2 3 · รู้จักแค่ DOM
// api = { current(): id, pick(id): boolean, off(): boolean } · คืน { sync(), dispose() } · ผูก event ในไฟล์นี้ (ไม่มี onclick ใน HTML)
import { WEAPON_HUD, WEAPON_IDS, WEAPONS } from './configWeapons.js';

function addStyle() {
  const st = document.createElement('style');
  st.textContent = WEAPON_HUD.css;
  document.head.append(st);
  return st;
}
function addButton(box, id, onPick) {
  const wp = WEAPONS[id], b = document.createElement('button'), key = document.createElement('kbd');
  b.type = 'button'; b.dataset.weapon = id; b.title = `${wp.label} (${wp.key.replace('Digit', '')})`;
  key.textContent = wp.key.replace('Digit', '');
  b.append(key, wp.label);
  b.addEventListener('click', () => onPick(id));
  box.append(b);
  return b;
}

export function createWeaponHud(api) {
  const mount = document.getElementById(WEAPON_HUD.mount), box = document.createElement('div'), style = addStyle();
  box.id = WEAPON_HUD.id; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'อาวุธ');
  const buttons = Object.fromEntries(WEAPON_IDS.map((id) => [id, addButton(box, id, (w) => { api.pick(w); sync(); })]));
  (mount ?? document.body).append(box);
  const keys = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const id = WEAPON_IDS.find((w) => WEAPONS[w].key === e.code);
    if (id) { api.pick(id); sync(); }
  };
  addEventListener('keydown', keys);
  /** ทำให้ปุ่มตรงกับอาวุธที่ถืออยู่ (เรียกทุกเฟรมได้ ถูกมาก) */
  let shown = '';
  function sync() {
    const cur = api.current(), off = api.off(), key = `${cur}|${off}`;
    if (key === shown) return;
    shown = key;
    for (const id of WEAPON_IDS) {
      const on = id === cur;
      buttons[id].classList.toggle('on', on); buttons[id].classList.toggle('off', off && !on);
      buttons[id].setAttribute('aria-pressed', String(on));
    }
  }
  sync();
  return { sync, box, dispose() { removeEventListener('keydown', keys); box.remove(); style.remove(); } };
}
