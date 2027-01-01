// butcherView.js — ภาพและเสียงระหว่างชำแหละ : เสียงมีดเบา ๆ เป็นจังหวะ และวางตัวที่หิ้วมาลงบนพื้นตรงหน้า · ไม่แก้สถานะเกม
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { BUTCHER_ACT, BUTCHER_VIEW as VIEW } from './configButcher.js';
import { CARRY_VIEW } from './configCarry.js';

const KINDS = Object.values(BUTCHER_ACT);

export async function createButcherView({ v, hero, sound, foot }) {
  let body = null, next = VIEW.cutFrom;
  new GLTFLoader().loadAsync(new URL(CARRY_VIEW.file, import.meta.url).href).then(({ scene }) => {
    body = scene.getObjectByName(CARRY_VIEW.root); body.visible = false; body.rotation.order = 'YXZ';
    body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    v.scene.add(body);
  }, (e) => console.warn(CARRY_VIEW.warn, e?.message ?? e));
  /** นอนขวางหน้าตัวเรา */
  function lay(on) {
    if (!body) return;
    body.visible = on; if (!on) return;
    const x = hero.at.x + Math.sin(hero.yaw) * VIEW.lay.front, z = hero.at.z + Math.cos(hero.yaw) * VIEW.lay.front;
    body.position.set(x, foot(x, z) + VIEW.lay.up, z); body.rotation.set(Math.PI / 2, hero.yaw + Math.PI / 2, 0);
  }
  function update() {
    const b = hero.busy, cutting = !!b && !b.hit && KINDS.includes(b.offer.kind);
    lay(cutting && b.offer.kind === BUTCHER_ACT.bag);
    if (!cutting) { next = VIEW.cutFrom; return; }
    if (b.t >= next) { next += VIEW.cutEvery; sound.play(VIEW.sound); }
  }
  return { update };
}
