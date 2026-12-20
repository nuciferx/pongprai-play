// คุมเฉพาะข้อนิ้วหลัง mixer จัดท่าตัวและข้อมือแล้ว
import { MathUtils, Quaternion } from 'three';
import { HAND } from './config.js';

function makeHand(rig, hand, fixedGrip) {
  const joints = hand.bones.map((index, i) => ({
    rotation: rig.bones[index].quaternion,
    open: new Quaternion().fromArray(hand.open[i]),
    fist: new Quaternion().fromArray(hand.fist[i]),
  }));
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
  const left = makeHand(rig, hands.left, fixedGrip);
  const right = makeHand(rig, hands.right, fixedGrip);
  return {
    update(dt, { tool, aim, working, runWeight }) {
      const free = working && !tool ? HAND.work : MathUtils.lerp(HAND.relax, HAND.run, runWeight);
      left(dt, aim >= 0 ? HAND.hold : free);
      right(dt, tool ? HAND.hold : free);
    },
  };
}
