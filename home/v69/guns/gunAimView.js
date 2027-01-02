// gunAimView.js — ลายเล็งบนพื้น แยกตามอาวุธ : วงหด (ปืนสั้น) พัด (ลูกซอง) จุดโค้งกับวงตก (ธนู) เส้นตรงกับจุดส่าย (หน้าไม้) · ไม่วาดอะไรบนตัวสัตว์
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { RETICLE as R } from './configGunFx.js';
import { SHOT } from './configGuns.js';
import { ahead, traceRay } from './gunShot.js';

/** จอมือถือ : ลายหนาขึ้น */
const thick = (m, C) => { const k = m.v.coarse ? R.touch : 1, out = { ...C }; for (const n of ['width', 'edge', 'dot']) if (out[n]) out[n] *= k; return out; };
const TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k;

/** แถบบนพื้น : draw(n, คู่จุด(i) → [[x, z], [x, z]]) ตามความสูงพื้น */
function createBand(m, most, opacity = R.opacity) {
  const pos = new Float32Array((most + 1) * 6), index = []; for (let i = 0; i < most; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setIndex(index);
  const mesh = new Mesh(geo, new MeshBasicMaterial({ color: R.color, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false, side: 2 })); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 4; m.v.scene.add(mesh);
  return {
    mesh, hide() { mesh.visible = false; },
    draw(n, pair, color = R.color) {
      for (let i = 0; i <= n; i++) pair(i / n, i).forEach(([x, z], k) => { const o = (i * 2 + k) * 3; pos[o] = x; pos[o + 1] = m.foot(x, z) + R.lift; pos[o + 2] = z; });
      geo.setDrawRange(0, n * 6); geo.attributes.position.needsUpdate = true; mesh.material.color.set(color); mesh.visible = true;
    },
  };
}
const ringPair = (c, r, w) => (k) => { const a = k * TAU, s = Math.sin(a), q = Math.cos(a); return [[c.x + s * (r - w / 2), c.z + q * (r - w / 2)], [c.x + s * (r + w / 2), c.z + q * (r + w / 2)]]; };
/** เส้นตรงหนา w จาก d0 ถึง d1 ตามทิศ yaw */
const linePair = (from, yaw, d0, d1, w) => (k) => { const p = ahead(from, yaw, mix(d0, d1, k)), x = Math.cos(yaw) * w / 2, z = -Math.sin(yaw) * w / 2; return [[p.x - x, p.z - z], [p.x + x, p.z + z]]; };

function pointStyle(m) {
  const C = thick(m, R.point), ring = createBand(m, C.segs), ticks = Array.from({ length: 4 }, () => createBand(m, 1));
  return { all: [ring, ...ticks], show(from, s) {
    const c = ahead(from, s.yaw, s.away), r = Math.max(C.min, s.away * Math.tan(s.spread)); ring.draw(C.segs, ringPair(c, r, C.width));
    ticks.forEach((t, i) => t.draw(1, linePair(c, s.yaw + (i * TAU) / 4, r + C.width, r + C.width + C.tick, C.width)));
  } };
}
function coneStyle(m) {
  const C = thick(m, R.cone), fill = Array.from({ length: C.rows }, (_, i) => createBand(m, C.segs, C.fill * (1 - i / C.rows))), edge = [-1, 1].map((k) => ({ k, band: createBand(m, C.segs, R.opacity * 0.8) }));
  return { all: [...fill, ...edge.map((e) => e.band)], show(from, s) {
    const at = (d, k) => { const p = ahead(from, s.yaw + (k * 2 - 1) * s.spread, d); return [p.x, p.z]; }, row = (i) => mix(C.from, s.away, i / C.rows);
    fill.forEach((f, i) => f.draw(C.segs, (k) => [at(row(i), k), at(row(i + 1), k)]));
    edge.forEach(({ k, band }) => band.draw(C.segs, linePair(from, s.yaw + k * s.spread, C.from, s.away * 0.8, C.edge)));
  } };
}
function drawStyle(m) {
  const C = thick(m, R.draw), ring = createBand(m, 40), dots = new InstancedMesh(new SphereGeometry(C.dot, 8, 6), new MeshBasicMaterial({ color: R.color, transparent: true, opacity: R.opacity, depthTest: false, depthWrite: false, fog: false }), C.dots), at = new Matrix4(), tone = new Color(), warn = new Color(R.warn);
  dots.visible = false; dots.frustumCulled = false; dots.renderOrder = 4; m.v.scene.add(dots);
  return { all: [ring, { hide() { dots.visible = false; } }], show(from, s) {
    const end = ahead(from, s.yaw, s.away), y0 = m.foot(from.x, from.z) + SHOT.hand, y1 = m.foot(end.x, end.z); tone.set(R.color).lerp(warn, s.tired);
    for (let i = 0; i < C.dots; i++) { const u = (i + 2.2) / (C.dots + 2), k = mix(0.6, 1, u); dots.setMatrixAt(i, at.makeScale(k, k, k).setPosition(mix(from.x, end.x, u), mix(y0, y1, u) + 4 * u * (1 - u) * s.arc, mix(from.z, end.z, u))); }
    dots.instanceMatrix.needsUpdate = true; dots.material.color.copy(tone); dots.visible = true;
    ring.draw(40, ringPair(end, mix(C.ring * 1.8, C.ring, s.k), C.width), tone);
  } };
}
function steadyStyle(m) {
  const C = thick(m, R.steady), line = createBand(m, C.segs, C.fade), dot = createBand(m, 20);
  return { all: [line, dot], show(from, s, away) {
    const stop = traceRay(m.S, from, s.yaw, s.away, away).d, near = Math.min(stop, away); line.draw(C.segs, linePair(from, s.yaw, C.from, Math.max(C.from + 0.1, stop), C.width));
    dot.draw(20, ringPair(ahead(from, s.yaw, near), C.dot * mix(1.5, 0.8, s.still) * 0.5, C.dot * mix(1.5, 0.8, s.still)));
  } };
}

/** → show(from, shape, ระยะถึงจุดที่ชี้) · shape = null ซ่อน */
export function createGunAim(m) {
  const styles = { point: pointStyle(m), cone: coneStyle(m), draw: drawStyle(m), steady: steadyStyle(m) }; let on = null;
  return (from, shape, away) => {
    if (on && on !== shape?.style) for (const b of styles[on].all) b.hide();
    on = shape?.style ?? null; if (on) styles[on].show(from, shape, away);
  };
}
