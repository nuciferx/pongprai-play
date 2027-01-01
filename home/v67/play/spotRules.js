// spotRules.js — ตำแหน่งของในตารางที่ผู้เล่นจัดเอง : วาง หมุน สลับที่ รวมกอง · ตรรกะล้วน ไม่รู้จักของว่าคืออะไร
// ชิ้น = { key, n, x, y, w, h } · จำนวนจริงอยู่ที่กระเป๋าหรือกองเสมอ ตำแหน่งที่จำไว้ปรับตามของที่มีทุกครั้ง (settle)
const inside = (p, W, H) => p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H;
const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const open = (list, p, W, H) => inside(p, W, H) && !list.some((q) => touch(p, q));
const turned = (p) => ({ ...p, w: p.h, h: p.w });
const ways = (p) => (p.w === p.h ? [p] : [p, turned(p)]);
export const same = (a, b) => !!a && !!b && a.key === b.key && a.x === b.x && a.y === b.y;

/** ช่องว่างแรกที่ชิ้นนี้ลงได้ ลองทั้งสองทิศ (แถวบนก่อน) → ชิ้นที่มีตำแหน่ง | null */
export function firstSpot(list, piece, W, H) {
  for (const p of ways(piece)) {
    for (let y = 0; y + p.h <= H; y++) for (let x = 0; x + p.w <= W; x++) { const at = { ...p, x, y }; if (open(list, at, W, H)) return at; }
  }
  return null;
}
/** วางทุกกองตามลำดับ → { placed, over } */
export function fill(list, pieces, W, H) {
  const placed = [...list], over = [];
  for (const p of pieces) { const at = firstSpot(placed, p, W, H); if (at) placed.push(at); else over.push(p); }
  return { placed, over };
}
/** ชิ้นที่จำไว้ยังใช้ได้ไหม : รูปทรงตรงกับของ อยู่ในตาราง ไม่ทับชิ้นก่อนหน้า */
function keep(saved, goods, shape, W, H) {
  const left = { ...goods }, out = [];
  for (const s of Array.isArray(saved) ? saved : []) {
    if (!s || !(left[s.key] > 0)) continue;
    const [a, b, most] = shape(s.key), p = { key: s.key, n: Math.min(s.n, most, left[s.key]), x: s.x, y: s.y, w: s.w, h: s.h };
    const fits = (p.w === a && p.h === b) || (p.w === b && p.h === a);
    if (!(p.n > 0) || !fits || !Number.isInteger(p.x) || !Number.isInteger(p.y) || !open(out, p, W, H)) continue;
    out.push(p); left[p.key] -= p.n;
  }
  for (const p of out) { const add = Math.min(shape(p.key)[2] - p.n, left[p.key]); if (add > 0) { p.n += add; left[p.key] -= add; } }   // ของเพิ่มเติมกองเดิมให้เต็มก่อน
  return { out, left };
}
/** ตำแหน่งที่จำไว้ + ของที่มีจริง → { placed, over } · ของใหม่ลงช่องว่าง ของเก่าอยู่ที่เดิม · ลงไม่หมดเพราะวางกระจาย = จัดใหม่ทั้งตาราง · split(ของ) → กอง */
export function settle(saved, goods, { shape, split, w, h }) {
  const { out, left } = keep(saved, goods, shape, w, h), now = fill(out, split(left), w, h);
  if (!now.over.length) return now;
  const fresh = fill([], split(goods), w, h);
  return fresh.over.length < now.over.length ? fresh : now;
}

/** วาง piece (มี x y w h ตามที่ต้องการ) ลงตาราง · from = ชิ้นเดิมในตารางเดียวกัน | null · ทับของชนิดเดียวกัน = รวมกอง ทับอย่างอื่น = สลับที่ → ตารางใหม่ | null = วางไม่ได้ */
export function lay(list, piece, from, { shape, w, h }) {
  if (!inside(piece, w, h)) return null;
  const rest = list.filter((p) => !same(p, from)), hit = rest.filter((p) => touch(p, piece));
  if (!hit.length) return [...rest, piece];
  const most = shape(piece.key)[2];
  if (hit.length === 1 && hit[0].key === piece.key && hit[0].n < most) {
    const k = Math.min(piece.n, most - hit[0].n), more = rest.map((p) => (p === hit[0] ? { ...p, n: p.n + k } : p));
    if (k === piece.n) return more;
    return from ? [...more, { ...from, n: piece.n - k }] : null;
  }
  const base = [...rest.filter((p) => !hit.includes(p)), piece], out = [...base];
  for (const p of [...hit].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const back = from ? ways(p).map((q) => ({ ...q, x: from.x, y: from.y })).find((q) => open(out, q, w, h)) : null, at = back ?? firstSpot(out, p, w, h);
    if (!at) return null;
    out.push(at);
  }
  return out;
}
/** หมุนชิ้นที่วางอยู่ : ที่เดิมก่อน แล้วขยับใกล้ ๆ แล้วช่องว่างไหนก็ได้ → { list, at } | null */
export function turnAt(list, p, { w, h }) {
  if (p.w === p.h) return null;
  const rest = list.filter((q) => !same(q, p)), t = turned(p), spots = [];
  for (let y = 0; y + t.h <= h; y++) for (let x = 0; x + t.w <= w; x++) spots.push({ ...t, x, y });
  const far = (q) => Math.abs(q.x + q.w / 2 - p.x - p.w / 2) + Math.abs(q.y + q.h / 2 - p.y - p.h / 2);
  const at = spots.filter((q) => open(rest, q, w, h)).sort((a, b) => far(a) - far(b))[0];
  return at ? { list: [...rest, at], at } : null;
}
