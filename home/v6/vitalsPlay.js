// vitalsPlay.js — ต่อกติกาความอิ่มกับแรง (vitals.js) เข้ากับแผนที่ไหนก็ได้ : แถบบนจอ ท่าหอบและเซ กองของที่หล่น การ์ดกิน เป็นลมแล้วกลับบ้าน
import { DodecahedronGeometry, Mesh, MeshStandardMaterial } from 'three';
import { ITEM, REVIVE, VITAL } from './config.js';
import { passNight } from './rules.js';
import { travel } from './trip.js';
import { eat, edibles, faint, pickDrop, slowOf, spend, stepVitals, strain, weight } from './vitals.js';

const PICK = 0.8, SACK = new DodecahedronGeometry(0.13, 0), CLOTH = new MeshStandardMaterial({ color: '#8A6A44', roughness: 1, flatShading: true });

/** ctx = { v, g, hud, where, height(x,z), play(events, at), leave() } · hero ส่งมาทีหลังผ่าน update */
export function createVitals(ctx) {
  const { v, g, hud, where } = ctx;
  let piles = [], pileKey = '', lastMin = g.min, lastBusy = null, down = false;

  /** วาดกองของที่หล่นบนแผนที่นี้ใหม่เมื่อจำนวนเปลี่ยน */
  function drawPiles() {
    const key = g.drops.map((d) => d.where + d.x).join(); if (key === pileKey) return; pileKey = key;
    for (const m of piles) v.scene.remove(m);
    piles = g.drops.map((d, i) => ({ d, i })).filter(({ d }) => d.where === where).map(({ d, i }) => {
      const m = new Mesh(SACK, CLOTH); m.scale.set(1.2, 0.7, 1); m.position.set(d.x, ctx.height(d.x, d.z) + 0.07, d.z); m.castShadow = true; m.userData.i = i;
      v.scene.add(m); return m;
    });
  }
  /** ท่าเหนื่อย : หอบ (ตัวขยับขึ้นลงถี่) และเดินเซเมื่อแรงใกล้หมด */
  function tired(hero, t) {
    const s = strain(g); if (!hero.root) return;
    hero.root.rotation.z = s > 0.6 && hero.pace > 0.1 ? Math.sin(t * 2.4) * 0.09 * (s - 0.6) / 0.4 : 0;
    hero.root.position.y += Math.sin(t * 9) * 0.006 * s;
  }
  function fall(hero) {
    if (down) return; down = true; ctx.leave();
    faint(g, where, hero.at, passNight); g.where = 'home';
    travel(hud, g, REVIVE, 'หน้ามืด… ล้มลงไป');
  }

  return {
    slow: () => slowOf(g),
    /** กองของที่หล่นไว้ใกล้ตัว → offer */
    offer(at) {
      const m = piles.find((p) => Math.hypot(p.position.x - at.x, p.position.z - at.z) < PICK);
      return m ? { kind: 'drop', i: m.userData.i, label: 'เก็บของที่หล่นไว้', anim: 'gather', tool: null, ms: 900, at: { x: m.position.x, z: m.position.z } } : null;
    },
    pick: (i) => pickDrop(g, i),
    /** การ์ดกินของดิบในกระเป๋า */
    menu() {
      const list = edibles(g);
      if (!list.length) return hud.say('ไม่มีอะไรกินได้ในกระเป๋า');
      hud.choose('กินอะไรดี', list.map((f) => ({ icon: f.id, label: `${ITEM[f.id]} (ดิบ)`, sub: `อิ่มขึ้น ${f.food} · มี ${g.bag[f.id]}`, ok: g.vit.food < VITAL.max })), (i) => ctx.play(eat(g, list[i].id), ctx.hero().at));
    },
    /** ทุกเฟรม หลัง hero.update */
    update(dt, t, hero) {
      if (down) return;
      const gameMin = Math.max(0, g.min - lastMin); lastMin = g.min;
      if (hero.busy && hero.busy !== lastBusy) spend(g, hero.busy.offer.anim); lastBusy = hero.busy;
      if (stepVitals(g, dt, hero.pace > 0.1, gameMin) && !hero.busy) return fall(hero);
      tired(hero, t); drawPiles();
      hud.vitals(g.vit.food, g.vit.energy, weight(g), VITAL.carry);
    },
  };
}
