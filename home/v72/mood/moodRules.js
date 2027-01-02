// moodRules.js — คณิตของบรรยากาศ : แรงลมตามเวลา และจังหวะลงรอยเท้า · ไม่รู้จักภาพ ไม่ import อะไร
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;

/** แรงลม ณ วินาที t → 0 (เบาสุด) ถึง 1 (กระโชก) : คลื่นช้าสามลูกที่ไม่ลงจังหวะกัน ส่วนใหญ่เบา นาน ๆ แรงที */
export function gustAt(t) {
  const w = 0.5 + 0.27 * Math.sin(t * 0.21) + 0.16 * Math.sin(t * 0.083 + 1.3) + 0.12 * Math.sin(t * 0.57 + 0.4);
  const k = clamp01((w - 0.3) / 0.68);
  return k * k * (3 - 2 * k);
}
/** ค่าในช่วง [ลมเบา, ลมแรง] */
export const byGust = ([lo, hi], k) => mix(lo, hi, k);

/** ตัวเดินหนึ่งตัว : เรียกทุกเฟรมด้วยตำแหน่งใหม่ → จุดลงเท้าที่เพิ่งเกิด [{ x, z, yaw }] สลับซ้ายขวา · กระโดดไกลเกิน jump = เริ่มนับใหม่ */
export function createStride({ step, wide }, jump) {
  let last = null, left = false;
  return (x, z) => {
    if (!last) { last = { x, z }; return []; }
    const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz);
    if (d > jump) { last = { x, z }; return []; }
    const out = [], n = Math.floor(d / step);
    for (let i = 1; i <= n; i++) {
      left = !left;
      const k = i * step / d, s = (left ? 1 : -1) * wide;
      out.push({ x: last.x + dx * k + dz / d * s, z: last.z + dz * k - dx / d * s, yaw: Math.atan2(dx, dz) });
    }
    if (n) last = { x: last.x + dx * n * step / d, z: last.z + dz * n * step / d };
    return out;
  };
}
/** รอยเก่าตลอดเส้นหัก pts ของสัตว์ชนิดหนึ่ง */
export function oldTrail(kind, pts, jump) {
  const stride = createStride(kind, jump), out = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    for (let k = 0; k <= n; k++) { const t = k / n, sway = 0.12 * Math.sin((i + t) * 5); out.push(...stride(a.x + (b.x - a.x) * t + sway, a.z + (b.z - a.z) * t)); }
  }
  return out;
}

/* ---------- หย่อมหิมะ : สูตรเดียวกับ snowAt ใน cover.js (ต้องแก้คู่กัน) ---------- */
const fract = (x) => x - Math.floor(x);
function hash(x, y) {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
}
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), s = (k) => k * k * (3 - 2 * k), u = s(x - i), w = s(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), w);
}
/** หิมะหนาแค่ไหนที่จุด (x, z) → 0–1 · fall = COVER.uFall */
export function snowAt(x, z, fall, shift = 0) {
  if (fall <= 0) return 0;
  const p = x * 0.88 + z * 0.48, q = z * 0.88 - x * 0.48;
  const n = noise(p * 0.16, q * 0.3) * 0.58 + noise(p * 0.5 + 7.3, q * 0.95 + 7.3) * 0.27 + noise(p * 3.1 + 2.7, q * 3.1 + 2.7) * 0.15;
  const k = clamp01((n + shift - (1 - fall - 0.03)) / 0.09);
  return k * k * (3 - 2 * k);
}
