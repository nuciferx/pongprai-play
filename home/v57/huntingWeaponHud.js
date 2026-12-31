// huntingWeaponHud.js — ช่องของในมือ : 6 ช่องรูปไอคอนตำแหน่งคงที่กลางล่างจอ · แตะหรือกดเลขเพื่อถือ · กดค้างหรือชี้เมาส์ขึ้นชื่อ · รู้จักแค่ DOM
// api = { current(): id | null, owned(): [id], order(): [id] ลำดับช่อง, count(id): จำนวนที่เหลือ (0 = ไม่ต้องแสดง), pick(id): boolean, off(): boolean, shut(): boolean คีย์ลัดใช้ไม่ได้ตอนนี้ }
// คืน { sync(), box, dispose() } · หน้าตาอยู่ใน ui/hud.css · ผูก event ในไฟล์นี้ (ไม่มี onclick ใน HTML)
import { KNIFE } from './ch1/configCraft.js';
import { KNIFE_HAND } from './ch1/configKnife.js';
import { MACHETE, MACHETE_HAND } from './ch1/configMow.js';
import { HAND_HUD } from './configHud.js';
import { WEAPONS } from './configWeapons.js';

const NAME = Object.freeze({ ...WEAPONS, [KNIFE]: KNIFE_HAND, [MACHETE]: MACHETE_HAND });
const el = (tag, cls) => { const d = document.createElement(tag); if (cls) d.className = cls; return d; };
const describe = (id) => [NAME[id].label, NAME[id].act].filter(Boolean).join(' · ');

function addSlot(box, i) {
  const b = el('button', 'hand'), key = el('kbd'), pic = el('img'), n = el('em');
  b.type = 'button'; key.textContent = String(i + 1); pic.alt = ''; pic.draggable = false;
  b.append(key, pic, n); box.append(b);
  return { b, pic, n, id: null };
}
/** ป้ายชื่อเหนือช่อง : ชี้เมาส์ หรือกดค้างบนจอสัมผัส (กดค้างแล้วปล่อยไม่นับเป็นการเลือก) */
function addTip(box, slots) {
  const tip = el('div'); let timer = 0, held = false;
  tip.id = HAND_HUD.tip; tip.hidden = true; box.append(tip);
  const show = (s) => { if (!s.id) return; tip.textContent = describe(s.id); tip.style.left = `${s.b.offsetLeft + s.b.offsetWidth / 2}px`; tip.hidden = false; };
  const hide = () => { clearTimeout(timer); tip.hidden = true; };
  for (const s of slots) {
    s.b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(s); });
    s.b.addEventListener('pointerdown', (e) => { held = false; if (e.pointerType !== 'mouse') timer = setTimeout(() => { held = true; show(s); }, HAND_HUD.hold); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) s.b.addEventListener(t, hide);
  }
  return { held: () => held };
}

export function createWeaponHud(api) {
  const box = el('div'), slots = Array.from({ length: HAND_HUD.slots }, (_, i) => addSlot(box, i));
  box.id = HAND_HUD.id; box.setAttribute('role', 'group'); box.setAttribute('aria-label', HAND_HUD.label);
  const tip = addTip(box, slots);
  document.body.append(box);
  const pick = (s) => { if (s.id && api.owned().includes(s.id)) { api.pick(s.id); sync(); } };
  for (const s of slots) s.b.addEventListener('click', () => { if (!tip.held()) pick(s); });
  const keys = (e) => {
    if (api.shut() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const s = slots.find((_, i) => HAND_HUD.key(i) === e.code);
    if (s) pick(s);
  };
  addEventListener('keydown', keys);
  /** ทำให้ช่องตรงกับของที่มีและที่ถืออยู่ (เรียกทุกเฟรมได้ ถูกมาก) : ของที่มีเรียงชิดซ้ายตาม order ช่องที่เหลือว่าง */
  let shown = '';
  function sync() {
    const cur = api.current(), off = api.off(), own = api.order().filter((id) => api.owned().includes(id));
    const key = `${cur}|${off}|${own}|${own.map(api.count)}`;
    if (key === shown) return;
    shown = key; box.hidden = !own.length;
    slots.forEach((s, i) => {
      const id = own[i] ?? null, on = !!id && id === cur, n = id ? api.count(id) : 0;
      s.id = id; s.b.disabled = !id; s.pic.hidden = !id; if (id) s.pic.src = HAND_HUD.icon(id);
      s.b.title = id ? describe(id) : ''; s.n.textContent = n ? String(n) : '';
      s.b.classList.toggle('on', on); s.b.classList.toggle('off', off && !on); s.b.setAttribute('aria-pressed', String(on));
    });
  }
  sync();
  return { sync, box, dispose() { removeEventListener('keydown', keys); box.remove(); } };
}
