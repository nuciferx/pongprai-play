// huntingMeleeHand.js — มือตีประชิดของผู้เล่น : ออกท่า แทง/ฟัน/ตวัด ผ่าน hero.act · ตัดสินโดนตอนถึง hit ของท่า · เสียงและควัน · เลือกอาวุธ · ไม่รู้จัก Three
// ใช้โดย huntingInput.js · m = เวที siteMain.js { g, S, v, hero, hud, rules: R, tap, play, sound }
import { MELEE, WEAPONS, WEAPON_TEXT } from './configWeapons.js';
import { WILD } from './configHunting.js';

export function createMeleeHand(m) {
  const { g, S, v, hero, hud, rules: R } = m;
  let turn = 0;   // ไม้ท่อนหวดสลับขวาซ้าย
  /** ตีประชิดหนึ่งครั้ง : หันหน้าเข้าเป้า → ออกท่าของอาวุธ → ตัดสินโดนตอนถึงจังหวะ hit ของท่า (ไม่ใช่ตอนกด) · ระหว่างท่าเดินไม่ได้และกดซ้ำไม่ซ้อน (hero.busy) · true = รับปุ่มไว้แล้ว */
  function swing(o) {
    const wp = WEAPONS[o.weapon];
    if (hero.busy || g.ride || !wp || o.weapon !== R.weapon) return true;
    const a = o.id == null ? null : R.herd.find((h) => h.id === o.id);
    if (a) hero.yaw = Math.atan2(a.x - hero.at.x, a.z - hero.at.z);
    m.tap.clear();
    const hit = () => m.play(R.melee(hero.at, hero.yaw, o.id), hero.at);
    const clip = wp.cuts ? wp.cuts[turn++ % wp.cuts.length] : wp.clip;
    if (!hero.act(clip, { onHit: hit, at: a ? { x: a.x, z: a.z } : null, tool: wp.tool ?? MELEE.grip })) hit();   // ยังไม่มีคลิป = ตัดสินทันที ไม่ให้ปุ่มค้าง
    return true;
  }
  /** เลือกอาวุธ (ปุ่ม HUD · คีย์ลัด) : ระหว่างท่า/ง้าง/หอกบิน เปลี่ยนไม่ได้ · true = เปลี่ยนแล้วหรือถืออยู่แล้ว */
  function select(id) {
    if (R.held === id) return true;
    if (hero.busy) { hud.say(WEAPON_TEXT.busy); return false; }
    if (!R.setWeapon(id)) return false;
    m.play([{ type: 'weapon', id }], hero.at);
    return true;
  }
  /** เหตุการณ์ melee จากกติกา : เสียงของอาวุธ · โดน = ควันกับเสียงเก็บ */
  function event(e) {
    if (e.type !== 'melee') return;
    const [id, loud] = WEAPONS[e.weapon].sound;
    m.sound.play(id, loud);
    if (!e.hit) return;
    v.burst({ x: e.x, y: S.footY(e.x, e.z), z: e.z }, WILD.puff, MELEE.puff);
    m.sound.play('find');
  }
  return { swing, select, event };
}
