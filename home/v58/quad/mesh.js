// mesh.js — ถังรวมสามเหลี่ยมสีต่อจุด (ก้อนเดียวจบ) และรูปทรงพื้นฐาน
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

const cache = new Map();
export const rgb = (hex) => { if (!cache.has(hex)) cache.set(hex, new Color(hex).toArray()); return cache.get(hex); };
export const tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lerp3 = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export const up = (p, h) => ({ x: p.x, y: p.y + h, z: p.z });
/** จุดในสี่เหลี่ยมบิด q[4] ที่สัดส่วน u (0→1), v (0→3) */
export const inQuad = (q, u, v) => lerp3(lerp3(q[0], q[1], u), lerp3(q[3], q[2], u), v);
export const middle = (q) => inQuad(q, 0.5, 0.5);
export const shrink = (q, k) => { const c = middle(q); return q.map((p) => lerp3(p, c, k)); };
/** ค่าสุ่มคงที่จากเลขสองตัว */
export const noise = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export class Bucket {
  constructor() { this.pos = []; this.col = []; }
  tri(a, b, c, color, cb = color, cc = color) {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(...color, ...cb, ...cc);
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  /** แท่งจากฐานหลายเหลี่ยม (เรียงแบบเดียวกับช่อง) */
  prism(base, h, side, top = side) {
    const hi = base.map((p) => up(p, h)), n = base.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(base[i], hi[i], hi[j], base[j], side); }
    for (let i = 1; i < n - 1; i++) this.tri(hi[0], hi[i], hi[i + 1], top);
  }
  /** กล่องหันตามมุม yaw · at = กลางฐาน */
  box(at, w, h, d, color, yaw = 0, top = color) {
    const c = Math.cos(yaw), s = Math.sin(yaw), p = (x, z) => ({ x: at.x + x * c + z * s, y: at.y, z: at.z - x * s + z * c });
    this.prism([p(-w / 2, -d / 2), p(-w / 2, d / 2), p(w / 2, d / 2), p(w / 2, -d / 2)], h, color, top);
  }
  /** คานเหลี่ยมจาก a ไป b */
  beam(a, b, r, color) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1e-6, L = Math.hypot(l, dy);
    const s = { x: -dz / l * r, y: 0, z: dx / l * r }, t = l < 1e-5 ? { x: r, y: 0, z: 0 } : { x: -dx / l * dy / L * r, y: l / L * r, z: -dz / l * dy / L * r };
    const o = (p, i, j) => ({ x: p.x + s.x * i + t.x * j, y: p.y + s.y * i + t.y * j, z: p.z + s.z * i + t.z * j }), R = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    R.forEach(([i, j], k) => { const [m, n] = R[(k + 1) % 4]; this.quad(o(a, i, j), o(b, i, j), o(b, m, n), o(a, m, n), color); });
    this.quad(...R.map(([i, j]) => o(b, i, j)), color);
  }
  /** กรวย/พุ่มเหลี่ยม : ฐาน n เหลี่ยมรัศมี r สูง h */
  cone(at, r, h, n, color, turn = 0) {
    const ring = Array.from({ length: n }, (_, i) => ({ x: at.x + Math.cos(turn - i / n * Math.PI * 2) * r, y: at.y, z: at.z + Math.sin(turn - i / n * Math.PI * 2) * r })), tip = up(at, h);
    ring.forEach((p, i) => this.tri(p, tip, ring[(i + 1) % n], tint(color, 0.92 + 0.16 * (i % 2))));
  }
  /** ก้อนเหลี่ยม (หิน พุ่มไม้) */
  lump(at, r, h, color, salt, n = 6) {
    const ring = (k, y) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2 + salt, q = r * k * (0.8 + 0.4 * noise(salt + i, k)); return { x: at.x + Math.cos(a) * q, y: at.y + y, z: at.z + Math.sin(a) * q }; });
    const a = ring(0.85, -0.04), b = ring(1, h * 0.45), top = { x: at.x + (noise(salt) - 0.5) * r * 0.4, y: at.y + h, z: at.z };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(a[i], b[i], b[j], a[j], tint(color, 0.84)); this.tri(b[i], top, b[j], tint(color, 1.02 + 0.12 * (i % 2))); }
  }
  /** โมเดลของเกม (รวมทุกชิ้น) */
  model(m, at, scale, yaw = 0, skip = []) {
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    for (const [name, p] of Object.entries(m.parts)) {
      if (skip.includes(name)) continue;
      for (let i = 0; i < p.pos.length; i += 3) this.pos.push(at.x + p.pos[i] * c + p.pos[i + 2] * s, at.y + p.pos[i + 1] * scale, at.z - p.pos[i] * s + p.pos[i + 2] * c);
      for (const v of p.col) this.col.push(v);
    }
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}
