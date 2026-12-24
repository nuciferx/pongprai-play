// knifeView.js — มีดบนตัวเรา : เหน็บเข็มขัดในปลอก หรืออยู่ในมือขวาระหว่างงานที่ใช้มีด · ไม่แก้สถานะเกม
import { Group, Matrix4 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { restInverseOf } from '../gearLogic.js';
import { SKIN } from '../heroSkin.js';
import { KNIFE } from './configCraft.js';
import { KNIFE_GEAR, KNIFE_TOOL, KNIFE_VIEW as VIEW } from './configKnife.js';
import { hasTool } from './mode.js';

function copyOf(scene) {
  const node = scene.getObjectByName(VIEW.root).clone(true);
  node.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  return node;
}
/** มีดในปลอก : กลุ่มที่แปลงพื้นที่กระดูกกลับเป็นพื้นที่ตัวละครท่าพัก จึงวางด้วยพิกัดตัวละครได้ตรง ๆ */
function beltKnife(scene) {
  const slot = new Group(), node = copyOf(scene);
  slot.matrixAutoUpdate = false; slot.matrix.copy(new Matrix4().fromArray(restInverseOf(SKIN.bones, VIEW.bone)));
  node.position.fromArray(VIEW.at); node.rotation.set(...VIEW.turn);
  slot.add(node);
  return slot;
}
function handKnife(scene) {
  const node = copyOf(scene);
  node.getObjectByName(VIEW.sheath).visible = false;
  return node;
}

/** → { hold(on), update() } · ถือในมือ : ใส่ tool: KNIFE_TOOL ใน offer (เห็นเฉพาะระหว่างท่า) หรือ hold(true) ค้างไว้จนกว่าจะ hold(false) (ระหว่างท่าอื่นเก็บเข้าเข็มขัด) */
export function createKnife({ g, hero }) {
  let belt = null, hand = null, root = null, held = false;
  new GLTFLoader().loadAsync(new URL(VIEW.file, import.meta.url).href)
    .then(({ scene }) => { belt = beltKnife(scene); hand = handKnife(scene); }, (e) => console.warn(VIEW.warn, e?.message ?? e));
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
      const own = hasTool(g, KNIFE), inHand = own && ((held && !hero.busy) || hero.busy?.offer.tool === KNIFE_TOOL);
      hand.visible = inHand; belt.visible = own && !inHand && !g.gearOff?.[KNIFE_GEAR];
    },
  };
}
