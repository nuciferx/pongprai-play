// moodTrees.js — ต้น TreeGen ในที่หนาว : ตัดช่อใบออกบางส่วนจากโมเดลเดิม (ลำต้นกิ่งครบ) ย้อมใบซีด และให้หิมะเกาะ
import { BufferGeometry } from 'three';
import { capped } from './cover.js';

const CARD = 4, cache = new WeakMap();
const roll = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
/** เก็บเฉพาะสัดส่วน keep ของแผ่นใบ (แผ่นละ 4 จุด) · แชร์จุดยอดเดิม เปลี่ยนแค่รายการสามเหลี่ยม */
export function thinLeaves(geo, keep) {
  const made = cache.get(geo); if (made?.[keep]) return made[keep];
  const n = geo.index ? geo.index.count : geo.attributes.position.count, at = (i) => (geo.index ? geo.index.getX(i) : i), index = [];
  for (let i = 0; i + 2 < n; i += 3) if (roll(Math.floor(at(i) / CARD)) < keep) index.push(at(i), at(i + 1), at(i + 2));
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr);
  out.setIndex(index); cache.set(geo, { ...made, [keep]: out });
  return out;
}
/** ชิ้นของต้นชนิด species → { geometry, material } ที่ใช้วาด · mat = วัสดุที่เตรียมอุโมงค์มองทะลุแล้ว */
export function winterTree(T, species, part, mat) {
  const look = T[species], leaf = part.material.alphaTest > 0;
  if (!look) return { geometry: part.geometry, material: mat };
  return { geometry: leaf ? thinLeaves(part.geometry, look.keep) : part.geometry, material: capped(mat, leaf ? { tone: look.tone, k: look.k, more: 0.12 } : { tone: look.bark, k: look.barkK, more: 0.02 }) };
}
