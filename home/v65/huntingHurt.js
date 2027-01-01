// huntingHurt.js — ผลของสัตว์ป่าต่อตัวเราฝั่งภาพ : ถูกผลักนุ่มตามทิศ (ผ่าน collide เดิม) · ท่าเซ · จอสั่นเบา · ขอบจอวาบอุ่น · กะพริบตอนกันโดนซ้ำ
// แรงหมด (down) = ท่า fall → จอจางดำ → ตื่นที่บ้านผ่าน m.vit.collapse (ทางเดียวกับเป็นลม ตัวเลือกแบบเบา) · ไม่รู้จักกติกาสัตว์ · ตัวหักแรงอยู่ฝั่งสมอง
// เหตุการณ์ : { type:'hurt', dirX, dirZ, loss } · { type:'down' } · disarm() = ปล่อยปุ่มที่ค้าง ยกเลิกง้างหอก/ตกปลา/ย่าง (ส่งมาจาก huntingInput.js)
import { HURT_VIEW as H, DOWN_VIEW as D } from './configHuntView.js';
import { WILD } from './configHunting.js';
import { advance } from './heroMove.js';
import { WOUND_CLIP as C, WOUND_VIEW } from './ch1/configWound.js';
import { fights, isDead } from './ch1/woundRules.js';
import { NUDGE } from './ch1/configFoe.js';

const ease = (k) => k * k * (3 - 2 * k), clamp01 = (k) => Math.max(0, Math.min(1, k));
/** ระยะที่ผลักไปแล้วเมื่อเวลาผ่าน t วินาที (นุ่ม เริ่มช้า จบช้า รวม H.push) */
export const pushAt = (t) => H.push * ease(clamp01(t / H.pushSec));

/** แผ่นเต็มจอที่ไม่รับนิ้ว (วาบ/ดำ) */
function sheet(css) {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;inset:0;pointer-events:none;opacity:0;z-index:2;${css}`; document.body.appendChild(d);
  return d;
}

export function createHurt(m, disarm) {
  const { v, hero, S } = m, canvas = v.renderer.domElement;
  const deep = fights(m.g), tint = deep ? WOUND_VIEW.flash : H.flash.color;   // deep = เปิดระบบบาดแผล : เจ็บจริง ขอบจอแดงคล้ำ ไม่กะพริบตัว หมูป่าชนล้ม
  const glow = sheet(`box-shadow:inset 0 0 ${H.flash.spread}px ${Math.round(H.flash.spread * 0.4)}px rgba(${tint},1)`), dark = sheet('background:#14181F');
  const st = { push: null, shake: 0, flash: 0, inv: 0, lean: null, clipT: 0, down: null };

  /** หยุดทุกอย่างที่มือกำลังทำ */
  function interrupt() { disarm(); hero.cancel?.(); m.tap?.clear(); }
  /** หน้าชนจากด้านหน้า (ถูกผลักถอยหลัง) = hurtFront · โดนจากข้างหลัง = hurtBack */
  const clipOf = (dx, dz) => {
    const ahead = dx * Math.sin(hero.yaw) + dz * Math.cos(hero.yaw), side = dz * Math.sin(hero.yaw) - dx * Math.cos(hero.yaw);   // side > 0 = มาจากซ้ายมือ
    if (deep && Math.abs(side) > Math.abs(ahead) && hero.actInfo(C.left)) return side > 0 ? C.left : C.right;
    return ahead < 0 ? H.clipFront : H.clipBack;
  };
  /** หมูป่าชนล้มหงาย แล้วลุกเอง */
  const knock = (e) => deep && e.kind === 'boar' && !!hero.act?.(C.down, { done: () => hero.act(C.up, {}) });

  function hurt(e) {
    if (m.g.ride || st.down || isDead(m.g)) return;
    const len = Math.hypot(e.dirX, e.dirZ) || 1, dx = e.dirX / len, dz = e.dirZ / len;
    if (e.kind === 'braced') { st.push = { dx, dz, t: 0, k: NUDGE.braced }; m.sound.play('thud', 0.6); return; }   // กันแรงผลักไว้ได้ : ถอยนิดเดียว
    interrupt(); hero.prepareHurt?.();
    st.push = { dx, dz, t: 0, k: NUDGE[e.kind] ?? 1 }; st.shake = H.shake.sec; st.flash = H.flash.sec; st.inv = H.invuln; st.clipT = 0;
    const name = clipOf(dx, dz);
    st.lean = knock(e) || hero.act?.(name, {}) ? null : { t: 0, sign: name === H.clipFront ? -1 : 1 };   // ไม่มีคลิป = เอนตัวด้วยโค้ด
    m.sound.play('thud'); v.burst({ x: hero.at.x, y: S.footY(hero.at.x, hero.at.z), z: hero.at.z }, WILD.puff, 6);
  }
  function down() {
    if (st.down || m.leaving) return;
    interrupt(); hero.prepareHurt?.(); hero.locked = true; st.push = null; st.lean = null;
    st.down = { t: 0, clip: !!hero.act?.(D.clip, {}), done: false };
  }
  function shove(dt) {
    const p = st.push; if (!p) return;
    const before = pushAt(p.t); p.t += dt;
    advance(hero.at, { x: p.dx, z: p.dz }, (pushAt(p.t) - before) * p.k, m.collide, H.step);
    if (p.t >= H.pushSec) st.push = null;
  }
  /** ท่าเซต้องคืนการบังคับภายใน H.control วินาที · ไม่มีคลิป = เอนตัวด้วยโค้ด */
  function stagger(dt) {
    if (hero.busy && [H.clipFront, H.clipBack, C.left, C.right].includes(hero.busy.offer.anim) && (st.clipT += dt) > H.control) hero.cancel();
    const l = st.lean; if (!l) { if (!st.down) hero.lean = 0; return; }
    l.t += dt; hero.lean = l.sign * H.lean * Math.sin(Math.PI * clamp01(l.t / H.leanSec));
    if (l.t >= H.leanSec) { st.lean = null; hero.lean = 0; }
  }
  function screen(dt, t) {
    st.shake = Math.max(0, st.shake - dt); st.flash = Math.max(0, st.flash - dt);
    const k = st.shake / H.shake.sec, amp = H.shake.px * k * k;
    canvas.style.transform = k > 0 ? `translate(${(Math.sin(t * H.shake.hz) * amp).toFixed(1)}px,${(Math.cos(t * H.shake.hz * 1.3) * amp * 0.7).toFixed(1)}px) scale(${H.shake.scale})` : '';
    glow.style.opacity = String((st.flash / H.flash.sec) * H.flash.alpha);
  }
  function blink(dt, t) {
    if (!hero.root) return;
    st.inv = Math.max(0, st.inv - dt);
    hero.root.visible = deep || st.inv <= 0 || (t * H.blinkHz) % 1 < H.blinkOn;
  }
  function fall(dt) {
    const s = st.down; if (!s) return;
    s.t += dt;
    if (!s.clip) hero.lean = -D.lean * ease(clamp01(s.t / D.fallSec));
    dark.style.opacity = String(ease(clamp01((s.t - D.fadeAt) / D.fadeSec)));
    if (!s.done && s.t >= D.fadeAt + D.fadeSec) { s.done = true; m.vit.collapse(hero, { faint: D.faint, caption: D.caption }); }
  }
  return {
    event(e) { if (e.type === 'hurt') hurt(e); else if (e.type === 'down') down(); },
    /** กำลังเซหรือล้ม = ห้ามเริ่มงานใหม่ (ปุ่มยังกดได้ตามปกติหลังคืนการบังคับ) */
    staggering: () => !!st.down || st.push !== null,
    update(dt, t) { shove(dt); stagger(dt); screen(dt, t); blink(dt, t); fall(dt); },
  };
}
