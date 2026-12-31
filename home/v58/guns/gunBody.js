// gunBody.js — วางท่าสำเร็จลงบนตัวเอก : ลำตัว หัว แขน ตามคลิป · ขาและสะโพกตามท่ายืนยิงเมื่อยืนนิ่ง · เท้าแตะพื้นเสมอ
// ค่าในคลิปเป็นทิศเทียบตัว จึงไม่ขึ้นกับท่าเดินข้างใต้ · ผู้เรียก (gunPose.js) เก็บและคืนกระดูกเอง
import { MathUtils, Quaternion, Vector3 } from 'three';
import { LOWER, MOVE_FEEL, STANCE } from './configGunMoves.js';
import { loadMoves } from './gunMoves.js';

const _q = new Quaternion(), _v = new Vector3(), smooth = (w) => w * w * (3 - 2 * w);

export function createGunBody(hero) {
  const now = new Map(), next = new Map(), legs = new Map(), w = { up: 0, low: 0 };
  let moves = null; loadMoves().then((m) => { moves = m; }, () => {});   // โหลดไม่ได้ = ใช้ท่าในโค้ดต่อ
  const step = (k, on, dt) => MathUtils.clamp(k + (on ? dt : -dt) / MOVE_FEEL.in, 0, 1);
  function turn(bone, want, k) {
    _q.copy(hero.root.quaternion).multiply(want); bone.quaternion.slerp(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(_q), k); bone.updateMatrixWorld(true);
  }
  const sole = (bones) => Math.min(...['LeftFoot', 'RightFoot'].map((n) => bones.get(n).getWorldPosition(_v).y));
  function stand(bones, k) {
    const hips = bones.get('Hips'), y = sole(bones);
    for (const n of LOWER) turn(bones.get(n), legs.get(n), k);
    hips.position.y += y - sole(bones); hips.updateMatrixWorld(true);
  }
  return {
    ready: () => !!moves, weight: () => smooth(w.up),
    /** move = [คลิป, วินาที] | null · bones = Map ชื่อ → กระดูก · k = น้ำหนักรวม */
    apply(bones, move, dt, k) {
      if (!moves) return;
      const first = w.up <= 0; w.up = step(w.up, !!move, dt); w.low = step(w.low, !!move && hero.pace < MOVE_FEEL.still && !hero.low?.(), dt);
      if (move) { moves.sample(move[0], move[1], next); const s = first ? 1 : 1 - Math.exp(-MOVE_FEEL.smooth * dt); for (const [n, q] of next) { if (!now.has(n)) now.set(n, q.clone()); now.get(n).slerp(q, s); } }
      if (w.up <= 0) return;
      if (w.low > 0) { if (!legs.size) moves.sample(STANCE, 0, legs); stand(bones, smooth(w.low) * k); }
      for (const n of moves.bones) if (!LOWER.includes(n)) turn(bones.get(n), now.get(n), smooth(w.up) * k);
    },
  };
}
