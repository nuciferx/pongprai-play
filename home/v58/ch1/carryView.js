// carryView.js — ภาพกระต่ายห้อยข้างตัว : ตำแหน่งตามกระดูกหลัง แต่ห้อยตรงลงพื้นเสมอและแกว่งตามก้าว · ไม่แก้สถานะเกม
import { Group, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { has } from '../bag.js';
import { mountInverseOf } from '../gearLogic.js';
import { SKIN } from '../heroSkin.js';
import { BUTCHER_ACT } from './configButcher.js';
import { packOf, seatOf } from './gearRules.js';
import { CARRY_ITEM, CARRY_VIEW as VIEW } from './configCarry.js';

export async function createCarryView({ g, hero }) {
  let scene;
  try { ({ scene } = await new GLTFLoader().loadAsync(new URL(VIEW.file, import.meta.url).href)); } catch (e) { console.warn(VIEW.warn, e?.message ?? e); return null; }
  const node = scene.getObjectByName(VIEW.root), swing = new Group(), spot = new Vector3(), lean = VIEW.lean;
  const anchor = new Vector3(), toBone = new Matrix4().fromArray(mountInverseOf(SKIN.bones, VIEW.bone));
  node.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  swing.add(node);
  /** จุดแขวน (ในพื้นที่ของกระดูก) ตามกระเป๋าใบที่สะพาย */
  function seat() { pack = packOf(g); const { at, turn } = VIEW.byPack[seatOf(pack)] ?? VIEW; anchor.fromArray(at).applyMatrix4(toBone); node.rotation.y = turn; }
  let pack = null, root = null, bone = null, phase = 0;
  /** เปลี่ยนชุดแล้วตัวใหม่ : ย้ายตามไป */
  function follow() { if (root === hero.root) return; root = hero.root; bone = root.getObjectByName(VIEW.bone); root.add(swing); }
  /** ตัวที่กำลังชำแหละวางอยู่บนพื้น (butcherView.js) ไม่ได้ห้อยอยู่ */
  const onGround = () => (hero.busy?.offer.kind === BUTCHER_ACT.bag && !hero.busy.hit ? 1 : 0);
  function update(dt) {
    swing.visible = has(g, CARRY_ITEM) > onGround();
    if (!swing.visible) return;
    if (pack !== packOf(g)) seat();
    follow(); root.updateMatrixWorld(true);
    swing.position.copy(root.worldToLocal(bone.localToWorld(spot.copy(anchor))));
    phase += lean.rate * hero.pace * dt;
    swing.rotation.set(lean.back * hero.pace + lean.step * hero.pace * Math.sin(phase), 0, -lean.out);
  }
  return { update };
}
