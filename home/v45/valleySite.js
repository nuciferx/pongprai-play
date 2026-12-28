// valleySite.js — แผนที่ใหญ่ขั้นแรก (ทดลองเดิน) : ต่อผังกับภาพตามข้อตกลงของ siteMain.js · เปิดด้วย ?ch=1&map=valley[&at=<จุดเริ่ม>]
import { UNIT, VALLEY, VALLEY_TEXT } from './configValley.js';
import { VITAL } from './config.js';
import { createValleyGrass } from './valleyGrass.js';
import { createValleyGround } from './valleyGround.js';
import { make } from './valleyPlan.js';
import { createValleyTown } from './valleyTown.js';
import { createValleyWater } from './valleyWater.js';

const BARS = Object.freeze(['food', 'energy', 'warm', 'wake']);
/** ระหว่างทดลองเดิน : เวลาหยุดตอนสาย ไม่หิว ไม่เหนื่อย */
function rest(g) {
  g.min = VALLEY.hour;
  for (const id of BARS) if (id in (g.vit ?? {})) g.vit[id] = VITAL.max;
  return [];
}
/** ม้าของเรารออยู่ข้างจุดเริ่มทุกครั้งที่เปิด */
function rules(g, S) {
  g.home = g.trial = true; g.ride = null; g.tools = { ...g.tools, compass: true };
  g.beasts = { ...g.beasts, horse: { where: S.id, ...S.horse, hunt: true } };
  return { step: rest, goal: () => null };
}
/** ตัวเลขความลื่นและตำแหน่ง (เมตร) มุมจอ · ไว้วัดผลเท่านั้น */
function meter(v) {
  const box = document.createElement('div'); let wait = 0;
  box.id = 'valley-meter'; box.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);padding:3px 10px;border-radius:9px;background:#2B2620B0;color:#F1E7D0;font:12px system-ui;pointer-events:none;z-index:5';
  document.body.append(box);
  return (dt, at) => {
    if ((wait -= dt) > 0) return; wait = 0.5;
    const { calls, triangles } = v.renderer.info.render;
    box.textContent = `${Math.round(v.pace.fps ?? 0) || '–'} ${VALLEY_TEXT.fps} · ${Math.round(at.x / UNIT)}, ${Math.round(at.z / UNIT)} ม. · ${Math.round(triangles / 1000)}k/${calls}`;
  };
}
function scenes(v, S, g, art) {
  v.camera.far = VALLEY.far; v.camera.updateProjectionMatrix();
  const ground = createValleyGround(v, S.start), grass = createValleyGrass(v), town = createValleyTown(v, art), show = meter(v);
  createValleyWater(v);
  return { finds() {}, work: null, trunk: null, update(dt, t, dark, at) { ground.update(at); grass.update(at); town.update(); show(dt, at); } };
}
export const SITE = Object.freeze({ id: VALLEY.id, view: VALLEY.view, make, rules, scenes, rigs: {}, hello: VALLEY_TEXT.hello });
