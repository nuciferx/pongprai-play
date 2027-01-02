// heroBench.js — นั่งบนที่นั่งจริง : ลดสะโพกจนก้นแตะผิวที่นั่ง เท้าอยู่ที่เดิม เข่างอตาม มือวางบนเข่าเดิม · เรียกหลัง mixer ทุกเฟรม
import { MathUtils, Quaternion, Vector3 } from 'three';
import { BENCH } from './configGrip.js';
import { aim, seatBottom } from './heroSeat.js';

const SIDES = ['Left', 'Right'], at = (b) => b.getWorldPosition(new Vector3());
/** งอแขน/ขาสองท่อนให้ปลายไปถึง to โดยข้อกลางงอทางเดิม และปลายหันทิศเดิม */
function reach(upper, lower, end, to) {
  const turn = end.getWorldQuaternion(new Quaternion()), a = at(upper), b = at(lower), c = at(end), l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const dir = to.clone().sub(a), d = Math.min(dir.length(), (l1 + l2) * 0.999), bend = b.clone().sub(a);
  dir.normalize(); bend.addScaledVector(dir, -bend.dot(dir)).normalize();
  const k = MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  aim(upper, lower, dir.clone().multiplyScalar(k).addScaledVector(bend, Math.sqrt(1 - k * k)), 1);
  aim(lower, end, to.clone().sub(at(lower)).normalize(), 1);
  end.quaternion.copy(lower.getWorldQuaternion(new Quaternion()).invert().multiply(turn)); end.updateMatrixWorld(true);
}

export function createBench(rig) {
  const bone = (n) => rig.root.getObjectByName(n), hips = bone('Hips');
  const limbs = SIDES.map((s) => ({ leg: ['UpLeg', 'Leg', 'Foot'].map((n) => bone(s + n)), arm: ['Arm', 'ForeArm', 'Hand'].map((n) => bone(s + n)) }));
  const touched = [hips, ...limbs.flatMap((l) => [...l.leg, ...l.arm])], saved = touched.map((b) => ({ p: new Vector3(), q: new Quaternion() }));
  let drop = 0, butt = null, dirty = false;
  return {
    /** คืนกระดูกเป็นค่าที่ mixer วางไว้ (เรียกก่อน mixer) */
    restore() { if (dirty) touched.forEach((b, i) => { b.position.copy(saved[i].p); b.quaternion.copy(saved[i].q); }); dirty = false; },
    /** k = นั่งลงแล้วแค่ไหน 0–1 · top = ผิวที่นั่งสูงเหนือพื้นที่ยืน (null = ไม่รู้ ใช้ท่าเดิม) */
    settle(dt, k, top) {
      if (k <= 0) { drop = 0; return; }
      if (butt === null && k >= 1) butt = seatBottom(rig.root);
      const want = top == null || butt === null ? 0 : (butt - top + BENCH.sink) * k;
      drop = MathUtils.damp(drop, want, BENCH.settle, dt);
      if (Math.abs(drop) < 1e-4) return;
      touched.forEach((b, i) => { saved[i].p.copy(b.position); saved[i].q.copy(b.quaternion); }); dirty = true;
      rig.root.updateMatrixWorld(true);
      const plan = limbs.map(({ leg, arm }) => ({ foot: at(leg[2]), knee: at(leg[1]), hand: at(arm[2]) }));
      hips.position.y -= drop; hips.updateMatrixWorld(true);
      limbs.forEach(({ leg, arm }, i) => { const p = plan[i]; reach(...leg, p.foot); reach(...arm, p.hand.add(at(leg[1]).sub(p.knee))); });
    },
  };
}
