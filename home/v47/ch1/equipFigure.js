// equipFigure.js — ภาพตัวเราสดในหน้ากระเป๋า : วาดตัวจริงด้วยกล้องแยกลงผืนเดิมก่อนเฟรมหลัก แล้วคัดลอกไปผืนของการ์ด · ลากเพื่อหมุน
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene } from 'three';
import { EQUIP_TEXT, FIGURE as F } from './configEquip.js';

function studio() {
  const scene = new Scene(), sun = new DirectionalLight(F.sun, F.sunK);
  scene.background = new Color(F.back); scene.add(sun, sun.target, new HemisphereLight(F.sky, F.ground, F.skyK));
  return { scene, sun, camera: new PerspectiveCamera(F.fov, F.w / F.h, 0.1, 10) };
}
function turnable(canvas, turn) {
  let from = null;
  canvas.addEventListener('pointerdown', (e) => { from = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (from === null) return; turn((e.clientX - from) * F.drag); from = e.clientX; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; });
}
export function createFigure({ v, hero }) {
  const { scene, sun, camera } = studio(), canvas = document.createElement('canvas'), { renderer } = v;
  let yaw = F.yaw, wait = 0;
  canvas.className = 'eq-figure'; canvas.setAttribute('aria-label', EQUIP_TEXT.turn); turnable(canvas, (d) => { yaw -= d; });
  function aim() {
    const { x, y, z } = hero.root.position, a = hero.root.rotation.y + yaw;
    camera.position.set(x + Math.sin(a) * F.dist, y + F.aim + F.up, z + Math.cos(a) * F.dist); camera.lookAt(x, y + F.aim, z);
    sun.position.set(x + Math.sin(a - 0.7) * 3, y + 3, z + Math.cos(a - 0.7) * 3); sun.target.position.set(x, y + F.aim, z);
  }
  /** ผืนเกมเก็บภาพไว้ถึงจบงานนี้เท่านั้น จึงต้องคัดลอกทันที · เฟรมหลักวาดทับเองหลังจากนี้ */
  function shoot() {
    const home = hero.root.parent, { shadowMap, domElement: from } = renderer, auto = shadowMap.autoUpdate, k = renderer.getPixelRatio(), w = Math.floor(F.w * k), h = Math.floor(F.h * k);
    aim(); scene.add(hero.root); shadowMap.autoUpdate = false;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, F.w, F.h); renderer.setViewport(0, 0, F.w, F.h);
    renderer.render(scene, camera);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); shadowMap.autoUpdate = auto; home.add(hero.root);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.getContext('2d').drawImage(from, 0, from.height - h, w, h, 0, 0, w, h);
  }
  return { canvas, update(dt) { if ((wait -= dt) > 0) return; wait = F.every; shoot(); } };
}
