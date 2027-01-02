// wildHill.js — ปั้นเขาจากเลขสุ่ม แล้วหาว่าน้ำไหลไปทางไหน (ต่อจากตัวสุ่มแผนที่ world2 ของ pp3) · ตรรกะล้วน · ความสูงเป็นเมตร
import { soft } from 'quad/relief.js';
import { WILD_GRID as G, WILD_HILL as H, WILD_PEAK as P } from './configWild.js';
import { crest, wander } from './ridge.js';

const { nx, nz, step } = G, TOTAL = nx * nz;
const span = ([a, b], k) => a + (b - a) * k;
/** จุดทางน้ำออก : สุ่มบนขอบด้านใดด้านหนึ่ง ไม่ชิดมุม */
function outlet(rng) {
  const side = Math.floor(rng() * 4), t = 0.25 + rng() * 0.5;
  return [[t * (nx - 1), 0], [t * (nx - 1), nz - 1], [0, t * (nz - 1)], [nx - 1, t * (nz - 1)]][side];
}
/** เขาสูงที่มีเหมือง : สุ่มที่ตั้งให้ห่างกัน ห่างขอบ และห่างทางน้ำออก (ที่แคบเกินก็ผ่อนระยะลงทีละนิด) → [{ i, j, r (ช่อง), high ม. }] */
function peaksOf(rng, out) {
  const edge = P.edge / step, list = [];
  for (let k = 0; list.length < P.n; k++) {
    const ease = Math.max(0.5, 1 - k / 900), i = edge + rng() * (nx - 1 - 2 * edge), j = edge + rng() * (nz - 1 - 2 * edge);
    if (Math.hypot(i - out[0], j - out[1]) * step < P.out * ease || list.some((p) => Math.hypot(i - p.i, j - p.j) * step < P.apart * ease)) continue;
    list.push({ i: Math.round(i), j: Math.round(j), r: span(P.r, rng()) / step, high: span(P.high, rng()) });
  }
  return list;
}
/** เนินพื้นถิ่นทุกจุดตาราง 0–high */
function rolling(out, salt) {
  const far = Math.hypot(nx, nz), y = new Float32Array(TOTAL); let lo = Infinity, hi = -Infinity;
  for (let j = 0, n = 0; j < nz; j++) for (let i = 0; i < nx; i++, n++) {
    let v = H.tilt * Math.hypot(i - out[0], j - out[1]) / far;
    for (let o = 0, a = 0.5, q = step / H.wave; o < H.octaves; o++, a /= 2, q *= 2) v += a * soft(i * q + 300, j * q + 300, salt + o * 13);
    y[n] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return y.map((v) => Math.max(0, (v - lo) / (hi - lo)) ** H.flat * H.high);
}
/** ยกเขาหนึ่งลูกขึ้นจากเนินเดิม : ตีนแผ่ ยอดแหลมมน มีสันกับร่องย่อย */
function raise(y, p, salt) {
  const most = Math.ceil(p.r * (1 + P.lobe)), [tall, wide] = P.ridge;
  for (let j = Math.max(0, p.j - most); j <= Math.min(nz - 1, p.j + most); j++) for (let i = Math.max(0, p.i - most); i <= Math.min(nx - 1, p.i + most); i++) {
    const dx = i - p.i, dz = j - p.j, d = Math.hypot(dx, dz), turn = d ? wander(dx / d * 1.5 + 50, dz / d * 1.5 + 50, salt) * Math.min(1, d / p.r * 3) : 0, t = Math.hypot(d, P.round / step) / (p.r * (1 + P.lobe * turn)); if (t >= 1) continue;
    const k = (1 - t) ** P.sharp, n = j * nx + i;
    y[n] = y[n] * (1 - (1 - P.calm) * k) + p.high * k + tall * (crest(i * step / wide, j * step / wide, salt + 5) - 0.6) * 4 * k * (1 - k);
  }
}
/** → { y ความสูงทุกจุดตาราง, peaks } */
export function hills(rng) {
  const out = outlet(rng), peaks = peaksOf(rng, out), salt = Math.floor(rng() * 9000), y = rolling(out, salt);
  peaks.forEach((p, k) => raise(y, p, salt + 101 + k * 17));
  return { y, peaks };
}

/** ลอนเบา ๆ ให้ที่ราบไม่เรียบเป็นโต๊ะ */
export function ripple(y, salt) {
  const [tall, wide] = H.ripple;
  return y.map((v, n) => v + tall * (soft((n % nx) * step / wide + 90, Math.floor(n / nx) * step / wide + 90, salt) - 0.5));
}

/** กองเรียงจากต่ำสุด */
function heap() {
  const ids = [], keys = [], swap = (a, b) => { [ids[a], ids[b]] = [ids[b], ids[a]]; [keys[a], keys[b]] = [keys[b], keys[a]]; };
  function sink() {
    for (let c = 0; ;) {
      const l = 2 * c + 1, r = l + 1; let m = c;
      if (l < ids.length && keys[l] < keys[m]) m = l;
      if (r < ids.length && keys[r] < keys[m]) m = r;
      if (m === c) return;
      swap(m, c); c = m;
    }
  }
  return {
    size: () => ids.length,
    push(id, key) { ids.push(id); keys.push(key); for (let c = ids.length - 1; c && keys[(c - 1) >> 1] > keys[c]; c = (c - 1) >> 1) swap(c, (c - 1) >> 1); },
    pop() { const top = ids[0], id = ids.pop(), key = keys.pop(); if (ids.length) { ids[0] = id; keys[0] = key; sink(); } return top; },
  };
}
export const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** เพื่อนบ้านแปดทิศของจุด n → visit(จุด, ระยะเป็นช่อง) */
export function around(n, visit) {
  const i = n % nx, j = (n - i) / nx;
  for (const [a, b] of AROUND) if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < nz) visit(n + a + b * nx, a && b ? Math.SQRT2 : 1);
}
/** เติมแอ่งจากขอบเข้าใน : y เต็มแล้ว (ทุกจุดมีทางน้ำลงถึงขอบ) · to = ไหลต่อไปจุดไหน · acc = พื้นที่รับน้ำ */
export function drain(raw) {
  const y = Float32Array.from(raw), to = new Int32Array(TOTAL).fill(-1), seen = new Uint8Array(TOTAL), order = [], q = heap();
  for (let n = 0; n < TOTAL; n++) { const i = n % nx, j = (n - i) / nx; if (!i || !j || i === nx - 1 || j === nz - 1) { q.push(n, y[n]); seen[n] = 1; } }
  while (q.size()) {
    const n = q.pop(); order.push(n);
    around(n, (m) => { if (seen[m]) return; seen[m] = 1; y[m] = Math.max(y[m], y[n] + 1e-4); to[m] = n; q.push(m, y[m]); });
  }
  const acc = new Float32Array(TOTAL).fill(1);
  for (const n of order.reverse()) if (to[n] >= 0) acc[to[n]] += acc[n];
  return { y, to, acc };
}
/** ทางที่ถูกที่สุดจาก from ไปทุกจุด · cost(a, b, ระยะ) = Infinity เดินไม่ได้ → { far ค่าเดิน, back จุดก่อนหน้า } */
export function spread(from, cost) {
  const far = new Float32Array(TOTAL).fill(Infinity), back = new Int32Array(TOTAL).fill(-1), done = new Uint8Array(TOTAL), q = heap();
  far[from] = 0; q.push(from, 0);
  while (q.size()) {
    const n = q.pop(); if (done[n]) continue;
    done[n] = 1;
    around(n, (m, d) => { const c = far[n] + cost(n, m, d); if (c < far[m]) { far[m] = c; back[m] = n; q.push(m, c); } });
  }
  return { far, back };
}
