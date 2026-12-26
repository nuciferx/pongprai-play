// huntingWeaponView.js — ขวานกับเคียวที่ถืออยู่ในมือขวา (หอกอยู่ที่ huntingSpearView.js) · ต่อกับที่จับ hero.spearGrip จึงเคลื่อนตามท่า chop / slash เอง
// ขวาน = treegen/tool_axe.glb (เมตร จุดจับที่ศูนย์ ด้ามตามแกน +y) · เคียว = art.tools.tool_sickle ตัวเดียวกับที่สวนใช้ ย่อเป็นเมตรตาม WEAPON_VIEW
import { boundsOf, buildStaticModel } from 'rig3d';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { HELD } from './configGrip.js';
import { WEAPONS, WEAPON_VIEW } from './configWeapons.js';

const RAD = Math.PI / 180, CLIPS = new Set(Object.values(WEAPONS).map((w) => w.clip).filter(Boolean));
let axeAsset;
const loadAxe = () => (axeAsset ??= new GLTFLoader().loadAsync(new URL(WEAPON_VIEW.axe.file, import.meta.url).href));

/** ด้านยาวสุดของโมเดลคงที่ (หน่วยเกม) */
function longest(model) {
  let b = null;
  for (const part of Object.values(model.parts)) { const p = boundsOf(part); b = b ? b.map((v, i) => (i < 3 ? Math.min(v, p[i]) : Math.max(v, p[i]))) : p; }
  return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
}
/** วางท่าในกรอบที่จับตามค่าใน config */
function pose(node, cfg) {
  node.rotation.set(cfg.rot[0] * RAD, cfg.rot[1] * RAD, cfg.rot[2] * RAD);
  node.position.set(cfg.pos[0] * WEAPON_VIEW.world, cfg.pos[1] * WEAPON_VIEW.world, cfg.pos[2] * WEAPON_VIEW.world);
  return node;
}
function sickle(art, mat) {
  const cfg = WEAPON_VIEW.sickle, model = buildStaticModel(art.tools[cfg.art], mat, { scale: 1 });
  model.scale.setScalar((cfg.metres * WEAPON_VIEW.world) / longest(art.tools[cfg.art]));
  return pose(model, cfg);
}
async function axe() {
  const cfg = WEAPON_VIEW.axe, { scene } = await loadAxe(), node = scene.clone();
  node.scale.setScalar(cfg.scale * WEAPON_VIEW.world);
  node.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return pose(node, cfg);
}

/** → { ready, update(weapon, away) } · weapon = id ที่ถือ · away = มือถืออย่างอื่นอยู่ (เบ็ด ย่าง นั่ง) */
export function createWeaponView(hero, art, mat) {
  const models = {};
  const ready = (async () => {
    try { models.sickle = sickle(art, mat); } catch (e) { console.warn('สร้างเคียวในมือไม่ได้', e); }
    try { models.axe = await axe(); } catch (e) { console.warn('โหลดขวานไม่ได้', e); }
    for (const [id, m] of Object.entries(models)) { m.visible = false; m.userData.held = HELD[id]; }
  })();
  /** ใช้ท่าตีอยู่หรืออยู่นิ่ง = เห็น · งานอื่นของ hero (เก็บ ถาง) ที่มีเครื่องมือของมันเอง = ซ่อน */
  const shown = () => !hero.busy || CLIPS.has(hero.busy.offer.anim);
  function update(weapon, away) {
    for (const [id, m] of Object.entries(models)) {
      const on = id === weapon && !away && !hero.sit && shown();
      m.visible = on;
      if (on && m.parent !== hero.spearGrip) hero.spearGrip.add(m);
    }
  }
  return { ready, update, models };
}
