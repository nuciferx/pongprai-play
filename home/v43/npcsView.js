// npcsView.js — ภาพชาวเมืองในแผนที่ย่อย : โหลดโครงกระดูก npc/<id>.json (โหลดครั้งเดียวต่อไฟล์) เล่นท่า idle หันมองผู้เล่นเมื่อเข้าใกล้
// ใช้วัสดุร่วม v.solid ไม่มีเงาแยก · ไกลเกิน TOWN.npc.active ไม่ขยับท่า (ประหยัดเครื่องมือถือ) · โหลดไม่ได้ = ข้ามคนนั้น แผนที่เล่นต่อได้
import { buildSkin, createMotion } from './heroSkin.js';
import { TOWN } from './configTown.js';
import { turnYaw, wantYaw } from './npcTalk.js';

const N = TOWN.npc, files = new Map();   // url → Promise<skin>
const fileOf = (n) => n.file ?? `npc/${n.id}.json`;
function load(url) {
  if (!files.has(url)) {
    files.set(url, fetch(new URL(url, import.meta.url)).then((r) => { if (!r.ok) throw new Error(url); return r.json(); }).catch((e) => { files.delete(url); throw e; }));
  }
  return files.get(url);
}

/** list = ผัง S.npcs · height(x,z) = ความสูงพื้น → { update(dt, at), ready } */
export function createNpcs(v, list = [], height) {
  const actors = [];
  const ready = Promise.all(list.map(async (n, i) => {
    try {
      const skin = await load(fileOf(n)), rig = buildSkin('default', v.solid, skin), motion = createMotion(rig);
      rig.mesh.castShadow = false;   // ไม่มีเงาแยก
      rig.root.position.set(n.x, height(n.x, n.z), n.z); rig.root.rotation.y = n.yaw ?? 0;
      v.scene.add(rig.root);
      actors.push({ n, rig, motion, yaw: n.yaw ?? 0 });
    } catch (e) { console.warn(`ชาวเมือง ${n.id} โหลดไม่ได้ : ${e.message}`); }
  }));
  return {
    ready,
    get loaded() { return actors.length; },
    update(dt, at) {
      for (const a of actors) {
        if (Math.hypot(a.n.x - at.x, a.n.z - at.z) > N.active) continue;
        a.yaw = turnYaw(a.yaw, wantYaw(a.n, at), dt);
        a.rig.root.rotation.y = a.yaw;
        a.motion.update(dt, 0, 0, false);
      }
    },
  };
}
