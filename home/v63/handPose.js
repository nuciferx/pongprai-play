// คุมเฉพาะข้อนิ้วหลัง mixer จัดท่าตัวและข้อมือแล้ว
import { MathUtils, Quaternion } from 'three';
import { HAND } from './config.js';
import { wrapThumb } from './handGrip.js';

function makeHand(rig, hand, fixedGrip, side) {
  const joints = hand.bones.map((index, i) => ({
    rotation: rig.bones[index].quaternion,
    open: new Quaternion().fromArray(hand.open[i]),
    fist: new Quaternion().fromArray(hand.fist[i]),
  }));
  wrapThumb(rig, hand.bones, joints.slice(0, 3).map((j) => j.fist), side);
  let grip = HAND.relax;
  function apply(dt, target) {
    grip = fixedGrip ?? MathUtils.damp(grip, target, HAND.speed, dt);
    for (const { rotation, open, fist } of joints) rotation.slerpQuaternions(open, fist, grip);
  }
  apply(0, HAND.relax);
  return apply;
}

export function createHandPose(rig, hands, fixedGrip) {
  if (!hands) return { update() {} };
  const left = makeHand(rig, hands.left, fixedGrip, 'Left');
  const right = makeHand(rig, hands.right, fixedGrip, 'Right');
  return {
    /** left right = แรงกำของชิ้นที่ถือค้าง (HELD.fist) · ไม่มี = ตามงานที่ทำ */
    update(dt, { tool, aim, working, runWeight, left: holdL, right: holdR }) {
      const free = working && !tool ? HAND.work : MathUtils.lerp(HAND.relax, HAND.run, runWeight);
      left(dt, holdL ?? (aim >= 0 ? HAND.hold : free));
      right(dt, holdR ?? (tool ? HAND.hold : free));
    },
  };
}
