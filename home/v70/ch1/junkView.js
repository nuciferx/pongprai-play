// junkView.js — ภาพกองขยะและซาก : โหลดโมเดลครั้งเดียว สลับกองเต็ม/คุ้ยแล้วตามโควตาของวัน และเสียงระหว่างคุ้ย · ไม่แก้สถานะเกม
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { JUNK_KIND, JUNK_VIEW as VIEW } from './configJunk.js';
import { digsLeft } from './junkRules.js';

/** m = เวทีของ siteMain.js · pile = แถวใน JUNK_PILES */
async function createJunkView(m, id, pile) {
  const look = pile.view ?? VIEW, { scene } = await new GLTFLoader().loadAsync(new URL(look.file, import.meta.url).href);
  const full = scene.getObjectByName(look.full), dug = scene.getObjectByName(look.dug);
  scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.position.set(pile.x, m.S.height(pile.x, pile.z), pile.z); scene.rotation.y = pile.yaw;
  m.v.scene.add(scene);
  let wait = 0, beat = 0;
  /** จังหวะเสียงตลอดท่าคุ้ย */
  function rustle(dt) {
    const o = m.hero.busy?.offer;
    if (o?.kind !== JUNK_KIND || o.i !== id) { wait = 0; return; }
    if ((wait -= dt) > 0) return;
    wait = VIEW.every; m.sound.play(VIEW.sounds[beat++ % VIEW.sounds.length], VIEW.loud);
  }
  const show = () => { full.visible = digsLeft(m.g, id) > 0; dug.visible = !full.visible; };
  show();
  return { update(dt) { show(); rustle(dt); } };
}
/** ทุกกองบนแผนที่ → { update(dt) } */
export async function createJunkViews(m, piles) {
  const views = await Promise.all(piles.map(([id, pile]) => createJunkView(m, id, pile)));
  return { update: (dt) => views.forEach((x) => x.update(dt)) };
}
