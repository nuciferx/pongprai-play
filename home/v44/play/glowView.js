// glowView.js — ของตรงหน้าสว่างขึ้น : แสงอุ่นที่ตัวของกับวงแสงจาง ๆ ที่พื้น · ของในฉากหลายชิ้นรวมเป็นก้อนเดียว จึงใช้แสงแทนการลากเส้นขอบรายชิ้น
import { AdditiveBlending, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight } from 'three';
import { GLOW } from './configPlay.js';

function haloTexture() {
  const c = document.createElement('canvas'), n = c.width = c.height = 128, x = c.getContext('2d'), fade = x.createRadialGradient(n / 2, n / 2, n * 0.2, n / 2, n / 2, n / 2);
  fade.addColorStop(0, '#fff0'); fade.addColorStop(0.55, '#fff4'); fade.addColorStop(0.72, '#fffc'); fade.addColorStop(0.8, '#fff5'); fade.addColorStop(1, '#fff0');
  x.fillStyle = fade; x.fillRect(0, 0, n, n);
  return new CanvasTexture(c);
}
/** → show(at | null, dt, t) ทุกเฟรม */
export function createGlow({ v, foot }) {
  const lamp = new PointLight(GLOW.color, 0, GLOW.reach, 1.2); lamp.userData.hint = true;   // ไม่ใช่ดวงไฟในฉาก : nightView.js ข้ามไป
  const halo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: haloTexture(), color: GLOW.color, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  halo.rotation.x = -Math.PI / 2; halo.renderOrder = 3; v.scene.add(lamp, halo);
  let k = 0;
  return (at, dt, t) => {
    k += ((at ? 1 : 0) - k) * Math.min(1, dt * 10);
    halo.visible = k > 0.02;
    if (at) {
      const y = foot(at.x, at.z), size = Math.max(GLOW.least, at.r ?? 0) * 2.6;
      lamp.position.set(at.x, y + GLOW.up, at.z); halo.position.set(at.x, y + 0.04, at.z); halo.scale.setScalar(size);
    }
    const beat = 0.85 + Math.sin(t * 3.2) * 0.15;
    lamp.intensity = k * beat * GLOW.light; halo.material.opacity = k * beat * GLOW.ring * (1 - v.dark * 0.5);
  };
}
