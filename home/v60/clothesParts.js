// clothesParts.js — ประกอบเสื้อผ้าเป็นชั้น (ตรรกะล้วน ไม่รู้จัก three/DOM) : ชิ้นที่ใส่ → ผิวเดียวรูปแบบเดียวกับ hero_skin*.json outfits
// ชิ้นใน gear/wear/*.json · สามเหลี่ยมที่ชิ้นอื่นปิดมิดแล้ว (hide) ไม่ถูกรวม จึงไม่ทะลุและไม่กินแรงเครื่อง

/** ลำดับชั้นจากในออกนอก · ช่องละหนึ่งชิ้น (base มีได้หลายชิ้นและถอดไม่ได้) */
export const WEAR_ORDER = Object.freeze(['base', 'inner', 'legs', 'feet', 'outer', 'head', 'strap']);
export const BASE_SLOT = 'base';

const rank = (p) => WEAR_ORDER.indexOf(p.slot);

/** ใส่ชิ้นใหม่ : ชิ้นเดิมในช่องเดียวกันหลุดออก · ใส่ซ้ำ = ถอด · worn = [ชื่อชิ้น] */
export function toggleWear(worn, name, pieces) {
  const slot = pieces[name]?.slot;
  if (!slot || slot === BASE_SLOT) return worn;
  if (worn.includes(name)) return worn.filter((n) => n !== name);
  return [...worn.filter((n) => pieces[n].slot !== slot), name];
}

/** ชิ้นที่วาดจริง : ฐานทุกชิ้น + ที่ใส่อยู่ เรียงในออกนอก */
export function wornPieces(worn, pieces) {
  return Object.values(pieces).filter((p) => p.slot === BASE_SLOT || worn.includes(p.piece)).sort((a, b) => rank(a) - rank(b));
}

/** สามเหลี่ยมของชิ้น p ที่ถูกชิ้นอื่นในรายการปิดไว้ */
export function hiddenOf(p, list) {
  const out = new Set();
  for (const other of list) for (const t of other.hide?.[p.piece] ?? []) out.add(t);
  return out;
}

function append(out, p, hidden) {
  const base = out.pos.length / 3, shade = out.pal.length;
  for (const key of ['pos', 'idx', 'w']) for (const v of p[key]) out[key].push(v);
  out.pal.push(...p.pal);
  p.col.forEach((c, t) => {
    if (hidden.has(t)) return;
    out.tri.push(p.tri[t * 3] + base, p.tri[t * 3 + 1] + base, p.tri[t * 3 + 2] + base);
    out.col.push(c + shade);
  });
}

/** worn + pieces → { pos, idx, w, tri, col, pal } ส่งให้ buildSkin ได้ทันที */
export function assemble(worn, pieces) {
  const out = { pos: [], idx: [], w: [], tri: [], col: [], pal: [] }, list = wornPieces(worn, pieces);
  for (const p of list) append(out, p, hiddenOf(p, list));
  return out;
}
