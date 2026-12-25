// huntingWeaponHud.js — ปุ่มเลือกอาวุธที่มี (หอก ขวาน เคียว · หินกับมีดในบทที่ 1) ต่อท้ายกล่องปุ่มทำงานมุมขวาล่าง · คีย์ลัด 1–5 · รู้จักแค่ DOM
// api = { current(): id | null, owned(): [id], pick(id): boolean, off(): boolean, shut(): boolean คีย์ลัดใช้ไม่ได้ตอนนี้ } · คืน { sync(), dispose() } · ผูก event ในไฟล์นี้ (ไม่มี onclick ใน HTML)
import { KNIFE } from './ch1/configCraft.js';
import { KNIFE_HAND } from './ch1/configKnife.js';
import { MACHETE, MACHETE_HAND } from './ch1/configMow.js';
import { HAND_IDS } from './ch1/huntRules.js';
import { WEAPON_HUD, WEAPONS } from './configWeapons.js';

const SLOT = Object.freeze({ ...WEAPONS, [KNIFE]: KNIFE_HAND, [MACHETE]: MACHETE_HAND });
function addStyle() {
  const st = document.createElement('style');
  st.textContent = WEAPON_HUD.css;
  document.head.append(st);
  return st;
}
function addButton(box, id, onPick) {
  const wp = SLOT[id], b = document.createElement('button'), key = document.createElement('kbd');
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
  const buttons = Object.fromEntries(HAND_IDS.map((id) => [id, addButton(box, id, (w) => { api.pick(w); sync(); })]));
  (mount ?? document.body).append(box);
  const keys = (e) => {
    if (api.shut() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const id = HAND_IDS.find((w) => SLOT[w].key === e.code);
    if (id && api.owned().includes(id)) { api.pick(id); sync(); }
  };
  addEventListener('keydown', keys);
  /** ทำให้ปุ่มตรงกับอาวุธที่ถืออยู่ (เรียกทุกเฟรมได้ ถูกมาก) */
  let shown = '';
  function sync() {
    const cur = api.current(), off = api.off(), own = api.owned(), key = `${cur}|${off}|${own}`;
    if (key === shown) return;
    shown = key; box.hidden = !own.length;
    for (const id of HAND_IDS) {
      const on = id === cur;
      buttons[id].hidden = !own.includes(id);
      buttons[id].classList.toggle('on', on); buttons[id].classList.toggle('off', off && !on);
      buttons[id].setAttribute('aria-pressed', String(on));
    }
  }
  sync();
  return { sync, box, dispose() { removeEventListener('keydown', keys); box.remove(); style.remove(); } };
}
