// waterHydro.js — สมการน้ำ (หน่วย เมตร วินาที) : คลื่นลม ฝาย Manning น้ำตก ลำพุ่ง hydraulic jump · ตรรกะล้วน ไม่รู้จักภาพ
import { makeRng } from 'quad/grid.js';

export const G = 9.81;
const hold = (v, a, b) => Math.max(a, Math.min(b, v)), blend = (a, b, v) => { const t = hold((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- คลื่นลมบนอ่าง ---------- */
/** คลื่นนัยสำคัญจากลมและระยะน้ำ (สูตร SMB น้ำลึก) → { high สูง, period คาบ } */
export function windSea(wind, fetch) {
  const x = G * fetch / wind ** 2;
  return { high: 0.0016 * Math.sqrt(x) * wind ** 2 / G, period: 0.2857 * Math.cbrt(x) * wind / G };
}
/** ลูกคลื่นย่อย [kx, kz, ω, ความสูงครึ่งลูก] : ω² = g·k (น้ำลึก) พลังงานรวมเท่าคลื่นนัยสำคัญ Hs = 4√(Σa²/2) */
export function waveSet({ speed, dir }, { fetch, count, spread, seed }) {
  const sea = windSea(speed, fetch), rng = makeRng(seed), face = Math.atan2(dir[1], dir[0]), out = [];
  for (let i = 0; i < count; i++) {
    const s = 0.62 + 1.5 * i / (count - 1), omega = 2 * Math.PI / sea.period * s, k = omega ** 2 / G, a = face + (rng() - 0.5) * 2 * spread * Math.min(1.4, s);
    out.push({ kx: Math.cos(a) * k, kz: Math.sin(a) * k, omega, raw: s ** -1.5 * Math.exp(-1.25 * (s ** -4 - 1)) });   // รูปสเปกตรัม Pierson–Moskowitz
  }
  const unit = sea.high / 4 / Math.sqrt(out.reduce((t, w) => t + w.raw ** 2 / 2, 0));
  return out.map((w) => [w.kx, w.kz, w.omega, w.raw * unit]);
}

/* ---------- น้ำไหลในร่อง ---------- */
/** Manning ร่องกว้าง : q = อัตราไหลต่อความกว้าง → { v, d } */
export function normalFlow(q, slope, n) { const d = (n * q / Math.sqrt(slope)) ** 0.6; return { v: q / d, d }; }
export const froude = (v, d) => v / Math.sqrt(G * d);
/** ความลึกหลัง hydraulic jump (Bélanger) */
export const jumpDepth = (d, fr) => d / 2 * (Math.sqrt(1 + 8 * fr * fr) - 1);
/** ช่วงน้ำตก [จุดขอบ, จุดตีน] ของแนว pts = [{ s ระยะราบสะสม, y }] */
function falls(pts, steep) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i - 1].y - pts[i].y < steep * (pts[i].s - pts[i - 1].s)) continue;
    if (out.at(-1)?.[1] === i - 1) out.at(-1)[1] = i; else out.push([i - 1, i]);
  }
  return out;
}
/** เติมแถวตามโค้งตกอิสระ y = y0 − D(t/T)² ระหว่างขอบกับตีน */
function arcs(pts, list, rows) {
  const out = []; let k = 0;
  for (let i = 0; i < pts.length; i++) {
    const f = list[k];
    if (!f || i < f[0]) { out.push({ ...pts[i], drop: 0 }); continue; }
    const a = pts[f[0]], b = pts[f[1]], D = a.y - b.y;
    for (let r = 0; r < rows; r++) {
      const t = r / rows, s = a.s + (b.s - a.s) * t, j = pts.findIndex((p) => p.s >= s), q = pts[Math.max(0, j - 1)], p = pts[j], m = p === q ? 0 : (s - q.s) / (p.s - q.s || 1);
      out.push({ x: q.x + (p.x - q.x) * m, z: q.z + (p.z - q.z) * m, half: q.half + (p.half - q.half) * m, s, y: a.y - D * t * t, drop: D * t * t, falling: true });
    }
    out.push({ ...b, drop: D, foot: D }); i = f[1]; k++;
  }
  return out;
}
/**
 * ไล่น้ำจากต้นถึงปลาย : pts = [{ x, z, y, half }] · Q ม³/วิ → แถวเดิม + { v ความเร็ว, d ความลึก, tau เวลาเดินทางสะสม, white ฟอง 0–1, falling, foot }
 * tau คือหัวใจของภาพ : ลายน้ำที่ผูกกับ (tau − เวลา) จะไหลเร็ว ยืด และหดตามความเร็วจริงเอง
 */
export function route(points, Q, n, o) {
  let s = 0;
  const pts = points.map((p, i) => ({ ...p, s: i ? (s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z)) : 0 })), rows = arcs(pts, falls(pts, o.fall), o.rows);
  let v = 0, tau = 0, white = 0, lip = 0;
  return rows.map((p, i) => {
    const b = rows[i - 1], next = rows[i + 1] ?? p, q = Q / (2 * p.half), ds = b ? Math.hypot(p.s - b.s, p.y - b.y) : 0;
    const slope = hold((p.y - next.y) / Math.max(0.1, next.s - p.s), o.least, 0.9), flow = normalFlow(q, slope, n);
    if (!b) v = flow.v;
    if (p.falling || p.foot) {
      if (!b?.falling) lip = Math.max(v, Math.cbrt(G * q));                         // ออกจากขอบที่ความเร็ววิกฤต
      v = Math.sqrt(lip ** 2 + 2 * G * p.drop * (1 - o.loss));                       // พลังงานศักย์กลายเป็นความเร็ว
      white = Math.max(white * 0.9, 1 - Math.exp(-p.drop / o.white));
    } else {
      const d = q / v, fr = froude(v, d), long = fr > 1 ? 6 * jumpDepth(d, fr) : 3, near = 1 - Math.exp(-ds / long), target = o.rapid * blend(0.9, 3.4, froude(flow.v, flow.d));
      v += (flow.v - v) * near;                                                      // หลังน้ำตกช้าลงภายในความยาว jump ≈ 6·d₂
      white += (target - white) * (target > white ? 1 - Math.exp(-ds / 3) : 1 - Math.exp(-ds / (long + 3)));
    }
    tau += ds / Math.max(0.05, b ? (v + b.v) / 2 : v);
    p.v = v; p.d = q / v; p.tau = tau; p.white = white;
    return p;
  });
}

/* ---------- น้ำล้นเขื่อน ---------- */
/** อัตราไหลต่อความกว้างผ่านสันฝาย q = C·H^1.5 */
export const weir = (c, head) => c * head ** 1.5;
/** ความเร็วบนรางหลังลงมา drop เมตร (พลังงาน × ส่วนที่เหลือจากเสียดทาน) */
export const chuteSpeed = (drop, keep) => keep * Math.sqrt(2 * G * Math.max(0, drop));
/** ระยะบนรางก่อนน้ำเริ่มขาว (Wood 1983) */
export function whiteFrom(q, sin, grain) { return 13.6 * grain * sin ** 0.0796 * (q / Math.sqrt(G * sin * grain ** 3)) ** 0.713; }
/** วิถีลำพุ่งจากปลายราง → [{ out, y, t }] จนตกถึง floor (ต่ำกว่าปลายราง) */
export function jet(v, angle, fall, rows) {
  const a = angle * Math.PI / 180, vx = v * Math.cos(a), vy = v * Math.sin(a), T = (vy + Math.sqrt(vy * vy + 2 * G * fall)) / G;
  return Array.from({ length: rows }, (_, i) => { const t = T * i / (rows - 1); return { out: vx * t, y: vy * t - G * t * t / 2, t, k: i / (rows - 1) }; });
}
