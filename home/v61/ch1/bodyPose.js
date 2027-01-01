// bodyPose.js — ท่าที่บอกว่าหนาวหรือง่วง : ตัวสั่น หาว เซ · ขยับ hero.root อย่างเดียวหลังท่าอื่นวางเสร็จแล้ว ไม่แตะความเร็วและสถานะเกม
import { BODY_POSE as P } from './configBody.js';
import { justFresh } from './freshRules.js';

/** 0 = ปกติ … 1 = หลอดหมด */
const low = (value, from) => Math.max(0, Math.min(1, (from - value) / from));

function shiver(root, k, t, still) {
  const S = P.shiver;
  root.position.x += Math.sin(t * S.hz) * S.x * k * (0.6 + 0.4 * Math.sin(t * 2.3));
  if (still) root.rotation.x += S.lean * k;
}
function drowse(root, k, t, still) {
  const D = P.drowse, at = t % D.yawnEvery;
  root.rotation.z += Math.sin(t * D.hz) * D.sway * k;
  if (!still) return;
  root.rotation.x += at < D.yawnSec ? -D.yawn * Math.sin(Math.PI * at / D.yawnSec) : D.nod * k * (0.5 + 0.5 * Math.sin(t * D.hz * 0.7));
}
/** บิดขี้เกียจ : ยืดตัวแอ่นหลังแล้วโยกข้าง · at = วินาทีตั้งแต่เริ่ม */
function stretch(root, at) {
  const S = P.stretch, k = Math.sin(Math.PI * at / S.sec) ** 2;
  root.rotation.x -= S.lean * k; root.position.y += S.rise * k; root.rotation.z += S.sway * k * Math.sin(at * 2.6);
}
/** → { alarm() เซหนึ่งครั้งตอนเตือน, update(dt, t, hero) } */
export function createBodyPose(g) {
  let left = 0, up = 0, woke = 0;   // woke = เช้าที่บิดตัวไปแล้ว
  return {
    alarm() { left = P.alarm.sec; },
    update(dt, t, hero) {
      const root = hero.root, A = P.alarm;
      left = Math.max(0, left - dt);
      if (!root || hero.busy || hero.seat) return;
      const still = hero.pace < 0.1, cold = low(g.vit.warm, P.shiver.from), tired = low(g.vit.wake, P.drowse.from);
      if (cold) shiver(root, cold, t, still);
      if (tired) drowse(root, tired, t, still);
      if (justFresh(g) && woke !== g.vit.fresh.from) { up += dt; stretch(root, Math.min(up, P.stretch.sec)); if (up >= P.stretch.sec || !still) { woke = g.vit.fresh.from; up = 0; } }
      if (!left) return;
      const k = Math.sin(Math.PI * left / A.sec);
      root.rotation.z += Math.sin(t * A.hz) * A.sway * k; root.rotation.x += A.lean * k;
    },
  };
}
