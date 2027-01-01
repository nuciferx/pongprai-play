// knifeView.js — มีดบนตัวเรา (มีดหยาบที่เข็มขัด มีดยาวข้างเป้) : อยู่ในปลอก หรืออยู่ในมือขวาระหว่างงานที่ใช้มีด · ไม่แก้สถานะเกม
import { Group, Matrix4 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { HELD } from '../configGrip.js';
import { mountInverseOf } from '../gearLogic.js';
import { markBody } from '../heroGhost.js';
import { SKIN } from '../heroSkin.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_GEAR, KNIFE_TOOL, KNIFE_VIEW } from './configKnife.js';
import { MACHETE, MACHETE_GEAR, MACHETE_TOOL, MACHETE_VIEW } from './configMow.js';
import { CLUB, CLUB_GEAR, CLUB_TOOL, CLUB_VIEW } from './configClub.js';
import { packOf, seatOf } from './gearRules.js';
import { hasTool } from './mode.js';

/** มีดแต่ละเล่ม : own = คีย์ใน g.tools · gear = ชิ้นใน g.gearOff · tool = ชื่อใน offer.tool · view = โมเดลและที่เหน็บ */
const BLADE = Object.freeze({ own: KNIFE, gear: KNIFE_GEAR, tool: KNIFE_TOOL, view: KNIFE_VIEW });
const LONG = Object.freeze({ own: MACHETE, gear: MACHETE_GEAR, tool: MACHETE_TOOL, view: MACHETE_VIEW });
const BIG = Object.freeze({ own: CLUB, gear: CLUB_GEAR, tool: CLUB_TOOL, view: CLUB_VIEW });

function copyOf(scene, VIEW) {
  const node = scene.getObjectByName(VIEW.root).clone(true);
  node.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; markBody(o); } });
  return node;
}
const SHEATHED = 'sheathed';
/** ที่เหน็บเปลี่ยนตามกระเป๋าใบที่สะพาย (VIEW.byPack) */
function seat(belt, VIEW, pack) {
  const node = belt.getObjectByName(SHEATHED), { at, turn } = VIEW.byPack?.[seatOf(pack)] ?? VIEW;
  node.position.fromArray(at); node.rotation.set(...turn);
}
/** มีดในปลอก : กลุ่มที่แปลงพื้นที่กระดูกกลับเป็นพื้นที่ตัวละครท่าพัก จึงวางด้วยพิกัดตัวละครได้ตรง ๆ */
function beltKnife(scene, VIEW) {
  const slot = new Group(), node = copyOf(scene, VIEW);
  node.name = SHEATHED;
  slot.matrixAutoUpdate = false; slot.matrix.copy(new Matrix4().fromArray(mountInverseOf(SKIN.bones, VIEW.bone)));
  slot.add(node);
  return slot;
}
function handKnife(scene, VIEW) {
  const node = copyOf(scene, VIEW);
  node.getObjectByName(VIEW.sheath).visible = false;
  node.rotation.y = VIEW.edge; node.userData.held = HELD[VIEW.held];   // คมหันออกทางปลายนิ้ว
  return node;
}

/** → { hold(on), update() } · ถือในมือ : ใส่ tool ของมีดเล่มนั้นใน offer (เห็นเฉพาะระหว่างท่า) หรือ hold(true) ค้างไว้จนกว่าจะ hold(false) (ระหว่างท่าอื่นเก็บเข้าปลอก) */
export const createKnife = (m) => createBlade(m, BLADE), createMachete = (m) => createBlade(m, LONG);
/** ไม้ท่อน : มีเฉพาะเกมที่ได้ไม้ท่อนแล้ว (ไม่โหลดโมเดลและท่าเปล่า ๆ) */
export function createClub(m) { if (!hasTool(m.g, CLUB)) return null; m.hero.prepareFight(); return createBlade(m, BIG); }
function createBlade({ g, hero }, { own: id, gear, tool, view: VIEW }) {
  let belt = null, hand = null, root = null, held = false, pack = null;
  new GLTFLoader().loadAsync(new URL(VIEW.file, import.meta.url).href)
    .then(({ scene }) => { belt = beltKnife(scene, VIEW); hand = handKnife(scene, VIEW); }, (e) => console.warn(VIEW.warn, e?.message ?? e));
  /** เปลี่ยนชุดแล้วตัวใหม่ : ย้ายมีดตามไป */
  function follow() {
    if (root === hero.root) return;
    root = hero.root; root.getObjectByName(VIEW.bone)?.add(belt); hero.spearGrip.add(hand);
  }
  return {
    hold(on) { held = !!on; },
    update() {
      if (!belt) return;
      follow();
      if (pack !== packOf(g)) { pack = packOf(g); seat(belt, VIEW, pack); }
      const own = hasTool(g, id), inHand = own && ((held && !hero.busy) || hero.busy?.offer.tool === tool);
      hand.visible = inHand; belt.visible = own && !inHand && !g.gearOff?.[gear];
    },
  };
}
