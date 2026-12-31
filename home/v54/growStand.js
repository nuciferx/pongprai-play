// growStand.js — ต้นไม้ TreeGen ของแผนที่หนึ่งขึ้นฉากเมื่อโหลดเสร็จ · โหลดไม่ได้ → ทรงกรวยกับลำต้นก้อนเดียว (ตำแหน่งและการชนเดิม)
import { STAND } from './config.js';
import { coneStand, createStand } from './forestStandView.js';

export function growStand(v, S) {
  let stand = null;
  createStand(S.trees, v, S.height).then((s) => {
    if (s) { stand = s; v.scene.add(s.group); } else v.put('trees', coneStand(S.trees, S.height), { mat: v.seeThrough(STAND.see) });
  });
  return { update: (at) => stand?.update(at), trunk: (t, angle, y) => stand?.trunk(t, angle, y), stats: () => stand?.stats() };
}
