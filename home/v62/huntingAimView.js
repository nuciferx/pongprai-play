// huntingAimView.js — ภาพตอนเล็งหอกเอง : วงบาง ๆ รอบตัวบอกระยะไกลสุดตอนนี้ (ตามความสูงพื้น โตตามการง้าง) · แปลงจุดบนจอเป็นจุดบนพื้น · ไม่วาดอะไรบนตัวสัตว์
// ใช้โดย huntingSpearView.js (วง) และ huntingInput.js (จุดใต้เมาส์)
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { AIM } from './configAim.js';

const RING = AIM.ring, TAU = Math.PI * 2;

/** วงแถบบางรอบจุด center รัศมี range วางตามความสูงพื้น S.footY · show(center, range) · hide() */
export function createAimRing(v, S) {
  const n = RING.segs, pos = new Float32Array((n + 1) * 2 * 3), index = [];
  for (let i = 0; i < n; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3)); geometry.setIndex(index);
  const mat = new MeshBasicMaterial({ color: RING.color, transparent: true, opacity: RING.opacity, depthWrite: false, fog: false });
  const mesh = new Mesh(geometry, mat);
  mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 4;
  v.scene.add(mesh);
  function show(c, range) {
    const half = RING.width / 2;
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, sx = Math.sin(a), cz = Math.cos(a);
      [range - half, range + half].forEach((r, k) => {
        const x = c.x + sx * r, z = c.z + cz * r, o = (i * 2 + k) * 3;
        pos[o] = x; pos[o + 1] = S.footY(x, z) + RING.lift; pos[o + 2] = z;
      });
    }
    geometry.attributes.position.needsUpdate = true; mesh.visible = true;
  }
  return { show, hide: () => { mesh.visible = false; } };
}

/** จุดบนพื้นใต้พิกเซลจอ (sx, sy) · ยิงรังสีจากกล้องแล้วไล่ความสูงพื้นซ้ำ 4 รอบ · มองขึ้นฟ้า = null */
export function createGroundPicker(v, S) {
  const o = new Vector3(), d = new Vector3();
  return (sx, sy) => {
    o.setFromMatrixPosition(v.camera.matrixWorld);
    d.set(sx / innerWidth * 2 - 1, -(sy / innerHeight * 2 - 1), 0.5).unproject(v.camera).sub(o).normalize();
    if (d.y > -1e-4) return null;
    let y = S.footY(v.cam.at.x, v.cam.at.z), p = { x: 0, z: 0 };
    for (let i = 0; i < 4; i++) { const t = (y - o.y) / d.y; p = { x: o.x + d.x * t, z: o.z + d.z * t }; y = S.footY(p.x, p.z); }
    return p;
  };
}
