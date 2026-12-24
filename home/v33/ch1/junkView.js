// junkView.js — ภาพกองขยะ : โหลดโมเดลครั้งเดียว สลับกองเต็ม/คุ้ยแล้วตามโควตาของวัน และเสียงระหว่างคุ้ย · ไม่แก้สถานะเกม
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { JUNK_KIND, JUNK_VIEW as VIEW } from './configJunk.js';
import { digsLeft } from './junkRules.js';

/** → { update(dt) } · m = เวทีของ siteMain.js · pile = แถวใน JUNK_PILES */
export async function createJunkView(m, id, pile) {
  const { scene } = await new GLTFLoader().loadAsync(new URL(VIEW.file, import.meta.url).href);
  const full = scene.getObjectByName(VIEW.full), dug = scene.getObjectByName(VIEW.dug);
  scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.position.set(pile.x, m.S.height(pile.x, pile.z), pile.z); scene.rotation.y = pile.yaw;
  m.v.scene.add(scene);
  let wait = 0, beat = 0;
  /** จังหวะเสียงตลอดท่าคุ้ย */
  function rustle(dt) {
    if (m.hero.busy?.offer.kind !== JUNK_KIND) { wait = 0; return; }
    if ((wait -= dt) > 0) return;
    wait = VIEW.every; m.sound.play(VIEW.sounds[beat++ % VIEW.sounds.length], VIEW.loud);
  }
  const show = () => { full.visible = digsLeft(m.g, id) > 0; dug.visible = !full.visible; };
  show();
  return { update(dt) { show(); rustle(dt); } };
}
