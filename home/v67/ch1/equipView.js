// equipView.js — ต่อหน้าตัวเรากับกระเป๋าเข้ากับเวที : ถอด/ใส่ เลือกของที่ถือ ภาพตัวเรา และมีดที่ถือค้างนอกทุ่งล่าสัตว์
import { dressGear } from '../wardrobe.js';
import { KNIFE } from './configCraft.js';
import { EQUIP_TEXT as T, HOLD_ANYWHERE } from './configEquip.js';
import { ME_CARD } from '../play/configPlay.js';
import { MACHETE } from './configMow.js';
import { CLUB } from './configClub.js';
import { clothesWord } from './clothesRules.js';
import { createEquipCard } from './equipCard.js';
import { pickTone } from './gearRules.js';
import { createFigure } from './equipFigure.js';
import { hold, inHand, rightHand, slotsOf, togglePiece } from './equipRules.js';
import { leftHand, lightTorch, stowTorch } from './torchRules.js';

export function createEquipView(m) {
  const { g, hero, hud } = m, hands = m.live?.hands ?? null, figure = createFigure(m);
  let entered = false;
  hud.paint(ME_CARD, createEquipCard({
    figure,
    read() { const hand = rightHand(g, hands); return { slots: slotsOf(g, hand.id), hand, left: leftHand(g), warmth: clothesWord(g) }; },
    toggle(id) { if (togglePiece(g, id)) dressGear(hero, g); },
    tone(id) { if (pickTone(g, id)) dressGear(hero, g); },
    hold(id) { if (hero.busy) hud.say(T.busy); else hold(g, hands, id); },
    holdLeft(id) { m.play(id ? lightTorch(g, m.S.id, hero.at) : stowTorch(g), hero.at); },
  }), T.title);
  document.getElementById('dress').hidden = true;   // หน้านี้แทนการ์ดของติดตัวแล้ว
  /** ในทุ่งล่าสัตว์ : เข้ามาแล้วถือเล่มเดิมต่อ และจำเล่มที่ถืออยู่กลับออกไป */
  function syncField() {
    if (!entered) { entered = true; if (inHand(g)) hands.pick(g.hand); }
    const id = hands.held(); g.hand = HOLD_ANYWHERE.includes(id) ? id : null;
  }
  function carry() {
    const id = m.leaving || g.ride || hero.sit || hero.seat || m.grill?.busy() ? null : inHand(g);
    if (id) hero.prepareSpear();   // ท่ากำมือค้างอยู่ในคลิปชุดนี้
    hero.holdSpear(!!id); m.knife?.hold(id === KNIFE); m.machete?.hold(id === MACHETE); m.club?.hold(id === CLUB);
  }
  return { update(dt) { if (hands) syncField(); else carry(); if (hud.picking(ME_CARD)) figure.update(dt); } };
}
