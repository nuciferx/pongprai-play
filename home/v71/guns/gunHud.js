// gunHud.js — ป้ายกระสุนเล็ก ๆ ตอนถืออาวุธยิง : รูปกระสุน ขีดนัดที่บรรจุอยู่ และจำนวนในเป้ · แตะ = บรรจุ · มือถืออยู่ใต้ปุ่มใหญ่ เป็นเลขแทนขีด
import { itemArt } from '../itemArt.js';
import { button, el, image } from '../play/dom.js';
import { AMMO, BOW, CROSSBOW, GUN_TEXT } from './configGuns.js';

export function createGunHud(onTap) {
  const pic = image(''), pips = el('i', 'pips'), have = el('b', 'have'), left = el('b'), box = button('p-ammo', onTap, pic, pips, have, left); let key = '';
  box.id = 'p-ammo'; box.hidden = true; box.setAttribute('aria-label', GUN_TEXT.reload); document.body.append(box);
  return (v) => {
    const now = v ? `${v.id}|${v.loaded}|${v.reserve}|${v.cap}` : ''; if (now === key) return;
    key = now; box.hidden = !v; if (!v) return;
    pic.src = itemArt(AMMO[v.id]); have.textContent = v.loaded; left.textContent = v.reserve; box.classList.toggle('empty', !v.loaded); box.classList.toggle('thin', v.id === BOW || v.id === CROSSBOW);
    pips.replaceChildren(...Array.from({ length: v.cap }, (_, i) => el('s', i < v.loaded ? 'on' : '')));
  };
}
