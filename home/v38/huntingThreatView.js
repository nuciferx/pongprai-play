// huntingThreatView.js — เสียงและฝุ่นของสัตว์ป่า : ขู่ พุ่ง ร้อง · หมาป่าหอน (เฉพาะจากเหตุการณ์ howl : ไกล ~70 หน่วย มีซ้ายขวา ตัวอื่นหอนตอบเหลื่อมกัน) · หมูป่าคุ้ยดิน · ไก่ป่ากระพือปีก · ม้าไม่มีคนขี่ตื่นตัวเมื่อหมาป่าใกล้ · ม้าที่ขี่อยู่ตกใจ (spook)
// เจ้าของเกมสั่ง (2026-12-23) : ไม่มีป้าย ! แถบแนวพุ่ง หรือลูกศรขอบจอ ผู้เล่นอ่านจากท่าทางสัตว์กับเสียง · หอนเป็นตัวเตือนหลักแทนเรดาร์
// อ่านอย่างเดียวจาก R.herd (state clip) และเหตุการณ์ warn charge wound spook howl · ไม่ตัดสินกติกา · ค่าทั้งหมดอยู่ configHuntView.js
import { CRITTER_SOUND as C, HOWL_VIEW as H, THREAT_VIEW as T } from './configHuntView.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hashOf = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 997;

export function createThreatView(m) {
  const { v, S, g, hero, sound } = m, seen = new Map();
  let horseGap = 0;
  const range = (x, z) => Math.hypot(x - hero.at.x, z - hero.at.z);
  const loud = (x, z) => clamp(1 - range(x, z) / T.hear, T.quiet, 1);
  /** ซ้ายขวาตามมุมกล้อง : ใกล้ตัวเรา = กลาง · ไกลออกไปค่อย ๆ เอียงไปด้านที่เสียงอยู่ */
  function pan(x, z) {
    const dx = x - hero.at.x, dz = z - hero.at.z, d = Math.hypot(dx, dz) || 1, yaw = v.cam.yaw;
    return clamp(((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d) * clamp(d / H.pan, 0, 1), -0.9, 0.9);
  }
  /** ความดังของหอนตามระยะ (ไกลสุด range = เบาแต่ยังได้ยิน · เกินนั้นเงียบ) */
  const howlLoud = (x, z) => { const d = range(x, z); return d > H.range ? 0 : H.floor + (1 - H.floor) * (1 - d / H.range) ** 1.6; };
  function howlAt(x, z, delay, pitch, gain) {
    const l = howlLoud(x, z) * gain; if (l > 0.01) sound.play('wolfHowl', l, { pan: pan(x, z), delay, pitch });
  }
  /** หอนจริง 1 ครั้ง + หมาป่าตัวอื่นหอนตอบเหลื่อมกัน (ตำแหน่งจากตัวนั้นเอง) */
  function howl(e) {
    howlAt(e.x ?? hero.at.x, e.z ?? hero.at.z, 0, 1, 1);
    const others = m.rules.herd.filter((h) => h.kind === 'wolf' && h.id !== e.id).slice(0, H.answers);
    others.forEach((h, i) => {
      const [lo, hi] = H.answerPitch, pitch = lo + (hi - lo) * hashOf(h.id);
      howlAt(h.x, h.z, H.answerAt + i * H.answerGap, pitch, H.answerLoud);
    });
  }
  /** ม้าที่ไม่มีคนขี่ตื่นตัวถ้าหมาป่าที่กำลังคุกคามอยู่ใกล้ */
  function horse(wolf, dt) {
    horseGap = Math.max(0, horseGap - dt);
    const h = g.beasts?.horse;
    if (!h || g.ride || h.where !== S.id || !wolf.some((w) => Math.hypot(w.x - h.x, w.z - h.z) <= T.horseAlert)) return;
    m.beasts?.alert(); if (horseGap <= 0) { horseGap = T.horseGap; sound.play('horseNeigh', Math.max(0.5, loud(h.x, h.z)), { pan: pan(h.x, h.z) }); }
  }
  /** เสียงเบา ๆ ของสัตว์ใกล้ตัว : หมูป่าคุ้ยดิน · ไก่ป่าบินขึ้น/กระพือปีก */
  function critter(h, dt) {
    const s = seen.get(h.id) ?? { clip: null, cd: hashOf(h.id) * C.dig.every }; seen.set(h.id, s); s.cd -= dt;
    const d = range(h.x, h.z), at = { pan: pan(h.x, h.z) };
    if (h.clip === 'root' && d <= C.dig.near && s.cd <= 0) { sound.play('dig', 1 - d / (C.dig.near * 1.4), at); s.cd = C.dig.every; }
    if (h.kind === 'pheasant' && (h.clip === 'takeoff' || h.clip === 'fly') && d <= C.wing.near) {
      if (s.clip !== h.clip && h.clip === 'takeoff') { sound.play('wings', 1 - d / (C.wing.near * 1.3), at); s.cd = C.wing.every; }
      else if (s.cd <= 0) { sound.play('wing', 1 - d / (C.wing.near * 1.3), at); s.cd = C.wing.every; }
    }
    s.clip = h.clip;
  }
  function update(dt) {
    const herd = m.rules.herd;
    horse(herd.filter((h) => h.visible && h.kind === 'wolf' && T.states.includes(h.state)), dt);
    for (const h of herd) if (h.visible) critter(h, dt);
  }
  /** เสียงและฝุ่นตามเหตุการณ์จากสมอง */
  function event(e) {
    const kind = e.kind, at = { x: e.x ?? hero.at.x, z: e.z ?? hero.at.z };
    if (e.type === 'howl') howl(e);
    if (e.type === 'warn' || e.type === 'charge') sound.play(T.sound[e.type][kind] ?? 'boarGrunt', loud(at.x, at.z), { pan: pan(at.x, at.z) });
    if (e.type === 'charge') v.burst({ x: at.x, y: S.footY(at.x, at.z), z: at.z }, T.dust.color, T.dust.n);
    if (e.type === 'wound') sound.play('yelp', loud(at.x, at.z), { pan: pan(at.x, at.z) });
    if (e.type === 'spook') { sound.play('horseNeigh'); m.beasts?.spook(); }
  }
  return { update, event };
}
